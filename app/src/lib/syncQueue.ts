import type { Portfolio, PortfolioChange } from '../types'
import { applyChange } from './journal'

/** Écriture faite sur cet appareil, pas encore confirmée par le serveur */
export type QueueEntry =
  | { id: string; kind: 'change'; change: PortfolioChange }
  /** `baseRevision` : version du serveur que l'utilisateur voyait en remplaçant tout */
  | { id: string; kind: 'replace'; portfolio: Portfolio; baseRevision: number }

/** Vrai si le serveur a déjà reçu cette écriture (réponse perdue en route) */
function alreadyApplied(portfolio: Portfolio, change: PortfolioChange): boolean {
  if (change.operations?.length) {
    const ids = new Set(portfolio.operations.map((op) => op.id))
    return change.operations.some((op) => ids.has(op.id))
  }
  const { remove } = change
  return !!remove && !portfolio.positions.some((p) => p.id === remove.assetId)
}

export interface ReplayResult {
  portfolio: Portfolio
  /** Écritures impossibles sur l'état du serveur (ligne supprimée ailleurs, par exemple) */
  rejected: QueueEntry[]
  /** Un remplacement complet a écrasé des changements venus d'un autre appareil */
  overwrote: boolean
  replaced: boolean
}

/** Rejoue les écritures en attente sur l'état du serveur : les apports de deux appareils s'additionnent */
export function replayQueue(remote: Portfolio, revision: number, queue: QueueEntry[]): ReplayResult {
  const result: ReplayResult = { portfolio: remote, rejected: [], overwrote: false, replaced: false }
  for (const entry of queue) {
    if (entry.kind === 'replace') {
      result.overwrote ||= entry.baseRevision !== revision
      result.replaced = true
      result.portfolio = entry.portfolio
      continue
    }
    if (alreadyApplied(result.portfolio, entry.change)) continue
    try {
      result.portfolio = applyChange(result.portfolio, entry.change)
    } catch {
      result.rejected.push(entry)
    }
  }
  return result
}
