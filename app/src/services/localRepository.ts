import { INITIAL_POSITIONS, SEED_DATE } from '../data/positions'
import { applyChange, ensureOpening } from '../lib/journal'
import type { Operation, Portfolio, PortfolioChange, Position } from '../types'
import type { PortfolioRepository, PortfolioState } from './portfolioRepository'
import { APP_MARK, NewerSchemaError, parseDocument, SCHEMA_VERSION } from './schema'

const DB_NAME = 'patrimoinepro'
/** Version des magasins IndexedDB, distincte de SCHEMA_VERSION (forme des données) */
const DB_VERSION = 1
const OPEN_TIMEOUT = 4000

interface Meta {
  schemaVersion: number
  savedAt: number
}
type StoreName = 'positions' | 'operations' | 'meta'
const STORES: StoreName[] = ['positions', 'operations', 'meta']

export const seedPortfolio = (): Portfolio =>
  ensureOpening({ positions: INITIAL_POSITIONS.map((p) => ({ ...p })), operations: [] }, SEED_DATE)

const request = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })

function openDatabase(onStale: () => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB ne répond pas')), OPEN_TIMEOUT)
    const open = indexedDB.open(DB_NAME, DB_VERSION)
    open.onupgradeneeded = () => {
      open.result.createObjectStore('positions', { keyPath: 'id' })
      open.result.createObjectStore('operations', { keyPath: 'id' })
      open.result.createObjectStore('meta')
    }
    open.onerror = () => {
      clearTimeout(timer)
      reject(open.error)
    }
    open.onsuccess = () => {
      clearTimeout(timer)
      const db = open.result
      // Safari peut fermer la base en arrière-plan : on la rouvrira à la demande
      db.onclose = onStale
      db.onversionchange = () => {
        db.close()
        onStale()
      }
      resolve(db)
    }
  })
}

/**
 * Dépôt local sur IndexedDB : cache des positions + journal des opérations.
 * Sans IndexedDB, il continue en mémoire et l'annonce (`mode: 'memory'`).
 */
export class LocalRepository implements PortfolioRepository {
  private db: Promise<IDBDatabase> | null = null
  private memory: Portfolio | null = null
  private memoryWarning = ''
  private channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB_NAME)

  async load(): Promise<PortfolioState> {
    if (this.memory) return this.memoryState(this.memory)
    try {
      return await this.transaction((tx) => this.read(tx))
    } catch (error) {
      this.memory = seedPortfolio()
      this.memoryWarning =
        error instanceof NewerSchemaError
          ? 'Vos données viennent d\'une version plus récente et n\'ont pas été touchées. Rechargez l\'application pour la mettre à jour.'
          : 'Le stockage de ce navigateur est indisponible. Exportez vos données avant de fermer.'
      return this.memoryState(this.memory)
    }
  }

  commit(change: PortfolioChange) {
    return this.write((current) => applyChange(current, change))
  }

  replaceAll(portfolio: Portfolio) {
    return this.write(() => portfolio)
  }

  async readBackup() {
    return this.memory ? null : this.transaction(async (tx) => (await request(tx.objectStore('meta').get('backup'))) ?? null)
  }

  subscribe(onExternalChange: () => void) {
    const { channel } = this
    channel?.addEventListener('message', onExternalChange)
    return () => channel?.removeEventListener('message', onExternalChange)
  }

  /** Lecture, calcul et écriture dans UNE transaction : deux onglets ne s'écrasent pas */
  private async write(update: (current: Portfolio) => Portfolio): Promise<PortfolioState> {
    if (this.memory) return this.memoryState((this.memory = update(this.memory)))
    const state = await this.transaction(async (tx) => {
      const current = await this.read(tx)
      const portfolio = update(current.portfolio)
      const savedAt = this.put(tx, portfolio)
      return { ...current, portfolio, savedAt, warning: undefined }
    })
    this.channel?.postMessage('changed')
    // Demande au navigateur de ne pas purger la base ; sans effet s'il refuse
    void navigator.storage?.persist?.().catch(() => {})
    return state
  }

  private async read(tx: IDBTransaction): Promise<PortfolioState> {
    const meta = tx.objectStore('meta')
    const [positions, operations, info, backup] = await Promise.all([
      request(tx.objectStore('positions').getAll() as IDBRequest<Position[]>),
      request(tx.objectStore('operations').getAll() as IDBRequest<(Operation & { seq: number })[]>),
      request(meta.get('info') as IDBRequest<Meta | undefined>),
      request(meta.getKey('backup')),
    ])
    const base = { mode: 'local' as const, hasBackup: backup !== undefined }
    const firstRun = !info && !positions.length && !operations.length
    if (firstRun) {
      const portfolio = seedPortfolio()
      return { ...base, portfolio, savedAt: this.put(tx, portfolio) }
    }

    const raw = {
      app: APP_MARK,
      schemaVersion: info?.schemaVersion,
      exportedAt: new Date().toISOString(),
      positions: positions.sort((a, b) => order(a) - order(b)),
      operations: operations.sort((a, b) => order(a) - order(b)),
    }
    try {
      const portfolio = parseDocument(raw)
      const savedAt = info!.schemaVersion < SCHEMA_VERSION ? this.put(tx, portfolio) : info!.savedAt
      return { ...base, portfolio, savedAt }
    } catch (error) {
      if (error instanceof NewerSchemaError) throw error
      // Données illisibles : copie brute mise de côté AVANT de repartir du départ
      meta.put(raw, 'backup')
      const portfolio = seedPortfolio()
      return {
        portfolio,
        savedAt: this.put(tx, portfolio),
        mode: 'local',
        hasBackup: true,
        warning: 'Vos données étaient illisibles. Les positions de départ ont été rechargées et une copie de secours conservée.',
      }
    }
  }

  private put(tx: IDBTransaction, { positions, operations }: Portfolio): number {
    const savedAt = Date.now()
    for (const [name, items] of [['positions', positions], ['operations', operations]] as const) {
      const store = tx.objectStore(name)
      store.clear()
      // `seq` garde l'ordre de saisie, qu'IndexedDB trierait sinon par identifiant
      items.forEach((item, seq) => store.put({ ...item, seq }))
    }
    tx.objectStore('meta').put({ schemaVersion: SCHEMA_VERSION, savedAt } satisfies Meta, 'info')
    return savedAt
  }

  /** Résout seulement une fois les données validées sur le disque */
  private async transaction<T>(run: (tx: IDBTransaction) => Promise<T>): Promise<T> {
    this.db ??= openDatabase(() => (this.db = null))
    let db: IDBDatabase
    try {
      db = await this.db
    } catch (error) {
      this.db = null
      throw error
    }
    const tx = db.transaction(STORES, 'readwrite')
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Enregistrement annulé'))
    })
    done.catch(() => {})
    try {
      const result = await run(tx)
      await done
      return result
    } catch (error) {
      try {
        tx.abort()
      } catch {
        // Transaction déjà terminée
      }
      throw error
    }
  }

  private memoryState(portfolio: Portfolio): PortfolioState {
    return { portfolio, savedAt: null, mode: 'memory', warning: this.memoryWarning, hasBackup: false }
  }
}

const order = (item: object) => (item as { seq?: number }).seq ?? 0
