import type { Portfolio, PortfolioChange } from '../types'

/** Où vivent réellement les données au moment présent */
export type StorageMode =
  /** Enregistré sur cet appareil (IndexedDB) */
  | 'local'
  /** Enregistré sur Supabase, avec un cache sur l'appareil */
  | 'remote'
  /** Stockage indisponible : tout sera perdu à la fermeture */
  | 'memory'

export interface PortfolioState {
  portfolio: Portfolio
  /** Dernier enregistrement réussi, en ms ; null si rien n'est durable */
  savedAt: number | null
  mode: StorageMode
  /** Écritures enregistrées sur l'appareil, en attente d'envoi au serveur */
  pending?: number
  /** Problème à signaler (données illisibles, stockage refusé…) */
  warning?: string
  /** Une copie brute de données illisibles est récupérable */
  hasBackup: boolean
}

/**
 * Contrat unique entre l'UI et le stockage. L'UI ne connaît que cette interface :
 * `LocalRepository` (appareil) et `SupabaseRepository` (serveur + cache) l'implémentent.
 * Chaque écriture est atomique et rejette sa promesse si rien n'a été enregistré.
 */
export interface PortfolioRepository {
  load(): Promise<PortfolioState>
  commit(change: PortfolioChange): Promise<PortfolioState>
  /** Remplace tout : import d'un fichier, annulation */
  replaceAll(portfolio: Portfolio): Promise<PortfolioState>
  /** Copie brute mise de côté quand les données étaient illisibles */
  readBackup(): Promise<unknown>
  /** Prévient des écritures faites ailleurs (autre onglet, autre appareil) */
  subscribe(onExternalChange: () => void): () => void
}
