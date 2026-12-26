import type { SupabaseClient } from '@supabase/supabase-js'
import { applyChange, newId } from '../lib/journal'
import { replayQueue, type QueueEntry } from '../lib/syncQueue'
import type { Operation, Portfolio, PortfolioChange } from '../types'
import { kv } from './kvStore'
import type { PortfolioRepository, PortfolioState } from './portfolioRepository'
import { APP_MARK, NewerSchemaError, parseDocument, SCHEMA_VERSION, SchemaError } from './schema'

/** Ce que l'appareil sait : l'écran s'affiche toujours depuis ici, même hors ligne */
interface CacheRecord {
  portfolio: Portfolio
  /** Version du serveur sur laquelle `portfolio` est fondé */
  revision: number
  queue: QueueEntry[]
  syncedAt: number | null
}

interface Remote {
  portfolio: Portfolio
  revision: number
}

const RETRY_MS = 30_000
const FRESH_MS = 5_000
const MAX_ATTEMPTS = 5

class SyncError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export const cacheKey = (userId: string) => `portfolio:${userId}`
const backupKey = (userId: string) => `backup:${userId}`

/**
 * Supabase avec cache local. Une écriture est d'abord mise en file sur l'appareil, puis
 * envoyée ; hors ligne elle attend. Les conflits sont résolus en rejouant la file sur la
 * dernière version du serveur, avec le même réducteur que le reste de l'application.
 */
export class SupabaseRepository implements PortfolioRepository {
  private running: Promise<void> | null = null
  private lastSync = 0
  private warning: string | undefined
  private listeners = new Set<() => void>()
  private channel: BroadcastChannel | null
  private key: string

  constructor(
    private client: SupabaseClient,
    private userId: string,
    /** Portefeuille de l'appareil, envoyé si le compte est encore vide */
    private initial: () => Promise<Portfolio>,
  ) {
    this.key = cacheKey(userId)
    this.channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(this.key)
  }

  async load(): Promise<PortfolioState> {
    let record = await kv.get<CacheRecord>(this.key)
    if (!record) {
      // Première ouverture sur cet appareil : le serveur est indispensable
      await this.sync()
      record = await kv.get<CacheRecord>(this.key)
      if (!record) throw new Error(this.warning ?? 'Connexion au serveur impossible.')
    } else if (Date.now() - this.lastSync > FRESH_MS) void this.sync()
    return this.state(record)
  }

  commit(change: PortfolioChange) {
    return this.enqueue(
      (record) => applyChange(record.portfolio, change),
      () => ({ id: newId(), kind: 'change', change }),
    )
  }

  replaceAll(portfolio: Portfolio) {
    return this.enqueue(
      () => portfolio,
      (record) => ({ id: newId(), kind: 'replace', portfolio, baseRevision: record.revision }),
    )
  }

  async readBackup() {
    return (await kv.get(backupKey(this.userId))) ?? null
  }

  subscribe(onExternalChange: () => void) {
    this.listeners.add(onExternalChange)
    const wake = () => {
      if (document.visibilityState === 'visible') void this.sync()
    }
    const retry = window.setInterval(() => {
      if (this.warning) return wake()
      void kv.get<CacheRecord>(this.key).then((r) => r?.queue.length && wake())
    }, RETRY_MS)
    addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    this.channel?.addEventListener('message', onExternalChange)
    return () => {
      this.listeners.delete(onExternalChange)
      clearInterval(retry)
      removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
      this.channel?.removeEventListener('message', onExternalChange)
    }
  }

  /** Nombre d'écritures pas encore envoyées */
  async pending() {
    return (await kv.get<CacheRecord>(this.key))?.queue.length ?? 0
  }

  /** Enregistre sur l'appareil, puis envoie sans faire attendre l'écran */
  private async enqueue(next: (record: CacheRecord) => Portfolio, entry: (record: CacheRecord) => QueueEntry) {
    const record = await kv.update<CacheRecord>(this.key, (current) => {
      if (!current) throw new Error('Portefeuille non chargé.')
      return { ...current, portfolio: next(current), queue: [...current.queue, entry(current)] }
    })
    this.channel?.postMessage('changed')
    void (this.running ?? Promise.resolve()).then(() => this.sync())
    return this.state(record!)
  }

  /** Ne rejette jamais : un échec devient un avertissement et la file est conservée */
  sync(): Promise<void> {
    return (this.running ??= this.exclusive(() => this.run()).finally(() => (this.running = null)))
  }

  /** Un seul onglet synchronise à la fois */
  private async exclusive(task: () => Promise<void>) {
    if (!navigator.locks) return task()
    await navigator.locks.request(`sync:${this.key}`, task)
  }

  private async run() {
    const before = this.warning
    let changed = false
    let notice: string | undefined
    try {
      for (let attempt = 1; ; attempt++) {
        try {
          const outcome = await this.pass()
          changed = outcome.changed
          notice = outcome.notice
          break
        } catch (error) {
          const conflict = error instanceof SyncError && error.code === 'PT409'
          if (!conflict || attempt === MAX_ATTEMPTS) throw error
        }
      }
      this.lastSync = Date.now()
      // L'avertissement d'un conflit résolu reste visible jusqu'à la prochaine ouverture
      this.warning = notice ?? (this.warning?.startsWith('Copie de secours') ? this.warning : undefined)
    } catch (error) {
      this.warning = describe(error)
    }
    if (changed || this.warning !== before) {
      this.listeners.forEach((notify) => notify())
      if (changed) this.channel?.postMessage('changed')
    }
  }

  private async pass(): Promise<{ changed: boolean; notice?: string }> {
    const [remote, record] = await Promise.all([this.fetchRemote(), kv.get<CacheRecord>(this.key)])

    if (!remote) {
      const portfolio = record?.portfolio ?? (await this.initial())
      const revision = await this.send(0, null, portfolio, true)
      await this.settle({ portfolio, revision }, record?.queue ?? [], 0)
      return { changed: true }
    }

    const queue = record?.queue ?? []
    if (!queue.length) {
      if (record?.revision === remote.revision) return { changed: false }
      await this.settle(remote, [], remote.revision)
      return { changed: true }
    }

    const result = replayQueue(remote.portfolio, remote.revision, queue)
    let notice: string | undefined
    if (result.rejected.length || result.overwrote) {
      await kv.update(backupKey(this.userId), () => ({
        savedAt: new Date().toISOString(),
        server: remote.portfolio,
        rejected: result.rejected,
      }))
      notice = result.rejected.length
        ? 'Copie de secours créée : une saisie n\'a pas pu s\'appliquer, sa ligne a été supprimée sur un autre appareil.'
        : 'Copie de secours créée : votre remplacement a écrasé des changements faits sur un autre appareil.'
    }
    const untouched = result.portfolio === remote.portfolio
    const revision = untouched ? remote.revision : await this.send(remote.revision, remote.portfolio, result.portfolio, result.replaced)
    await this.settle({ portfolio: result.portfolio, revision }, queue, remote.revision)
    return { changed: true, notice }
  }

  /** Adopte l'état du serveur en gardant les saisies faites pendant l'envoi */
  private async settle(server: Remote, sent: QueueEntry[], previousRevision: number) {
    const done = new Set(sent.map((e) => e.id))
    await kv.update<CacheRecord>(this.key, (current) => {
      const queue = (current?.queue ?? [])
        .filter((e) => !done.has(e.id))
        .map((e) => (e.kind === 'replace' && e.baseRevision === previousRevision ? { ...e, baseRevision: server.revision } : e))
      return {
        portfolio: replayQueue(server.portfolio, server.revision, queue).portfolio,
        revision: server.revision,
        queue,
        syncedAt: Date.now(),
      }
    })
  }

  private async fetchRemote(): Promise<Remote | null> {
    const { data, error } = await this.client.rpc('load_portfolio')
    if (error) throw new SyncError(error.code ?? '', error.message)
    if (!data) return null
    const raw = data as { revision: number; schemaVersion: number; positions: unknown[]; operations: Operation[] }
    const portfolio = parseDocument({
      app: APP_MARK,
      schemaVersion: raw.schemaVersion,
      exportedAt: new Date().toISOString(),
      positions: raw.positions,
      // Postgres écrit « +00:00 », l'application attend « Z »
      operations: raw.operations.map((op) => ({ ...op, date: new Date(op.date).toISOString() })),
    })
    return { portfolio, revision: raw.revision }
  }

  private async send(base: number, from: Portfolio | null, to: Portfolio, replace: boolean): Promise<number> {
    const known = new Set(from?.operations.map((op) => op.id))
    const kept = new Set(to.operations.map((op) => op.id))
    const { data, error } = await this.client.rpc('save_portfolio', {
      base_revision: base,
      schema_version: SCHEMA_VERSION,
      positions: to.positions,
      added: replace ? to.operations : to.operations.filter((op) => !known.has(op.id)),
      removed: replace ? null : [...known].filter((id) => !kept.has(id)),
    })
    if (error) throw new SyncError(error.code ?? '', error.message)
    return data as number
  }

  private async state(record: CacheRecord): Promise<PortfolioState> {
    return {
      portfolio: record.portfolio,
      savedAt: record.syncedAt,
      mode: 'remote',
      pending: record.queue.length,
      warning: this.warning,
      hasBackup: (await this.readBackup()) !== null,
    }
  }
}

function describe(error: unknown): string | undefined {
  if (error instanceof NewerSchemaError) return 'Vos données viennent d\'une version plus récente. Rechargez l\'application.'
  if (error instanceof SchemaError) return `Données du serveur illisibles, rien n'a été modifié. ${error.message}`
  if (!(error instanceof SyncError)) return 'Synchronisation impossible, nouvel essai automatique.'
  switch (error.code) {
    case 'PT426':
      return 'Vos données viennent d\'une version plus récente. Rechargez l\'application.'
    case 'PGRST202':
      return 'La base Supabase n\'est pas initialisée : exécutez le fichier SQL de migration.'
    case '42501':
    case 'PGRST301':
    case 'PGRST303':
      return 'Session expirée : déconnectez-vous puis reconnectez-vous.'
    case '':
      // Coupure réseau : l'indicateur « Hors ligne » suffit quand le téléphone le sait déjà
      return navigator.onLine ? 'Serveur injoignable, nouvel essai automatique.' : undefined
    default:
      return `Le serveur a refusé l'enregistrement (${error.code}). Vos saisies restent sur cet appareil.`
  }
}
