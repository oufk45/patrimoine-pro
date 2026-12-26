import type { AssetClass, Envelope, EnvelopeFilter, Position, Region } from '../types'

interface Seed {
  date: string
  positions: Position[]
}

/**
 * Positions de départ facultatives, dans `seed.local.json` (ignoré par Git : vos montants ne quittent pas votre machine).
 * Sans ce fichier, ou avec Supabase, l'application démarre vide et se remplit par l'import JSON.
 */
const local = import.meta.env.VITE_SUPABASE_URL ? {} : import.meta.glob<Seed>('./seed.local.json', { eager: true, import: 'default' })
const seed: Seed | undefined = Object.values(local)[0]

export const SEED_DATE = seed?.date ?? new Date().toISOString()
export const INITIAL_POSITIONS: Position[] = seed?.positions ?? []

/** Modèles proposés quand l'enveloppe CTO / Crypto est vide */
export const CATALOG: { id: string; name: string; tag: string; envelope: Envelope }[] = [
  { id: 'btc', name: 'Bitcoin', tag: 'BTC', envelope: 'CRYPTO' },
  { id: 'eth', name: 'Ethereum', tag: 'ETH', envelope: 'CRYPTO' },
  { id: 'sol', name: 'Solana', tag: 'SOL', envelope: 'CRYPTO' },
  { id: 'new-cto', name: '', tag: 'CTO', envelope: 'CTO' },
]

export const DEFAULT_DCA_WEIGHTS = { sp500: 45, world: 30, em: 15, topix: 10 }

export const ENVELOPE_LABEL: Record<Envelope, string> = {
  PEA: 'PEA',
  CTO: 'CTO',
  CRYPTO: 'Crypto',
  CASH: 'Liquidités',
}

export const CLASS_META: Record<AssetClass, { label: string; color: string }> = {
  ETF: { label: 'ETF', color: 'var(--color-etf)' },
  STOCK: { label: 'Actions vives', color: 'var(--color-stock)' },
  CRYPTO: { label: 'Crypto', color: 'var(--color-crypto)' },
  CASH: { label: 'Cash', color: 'var(--color-cash)' },
}

export const REGION_LABEL: Record<Region, string> = {
  US: 'États-Unis',
  EUROPE: 'Europe',
  EMERGING: 'Émergents / Asie',
  JAPAN: 'Japon',
  OTHER: 'Autres pays développés',
}

export const FILTERS: { id: EnvelopeFilter; label: string }[] = [
  { id: 'ALL', label: 'Tous' },
  { id: 'PEA', label: 'PEA' },
  { id: 'CTO_CRYPTO', label: 'CTO / Crypto' },
  { id: 'CASH', label: 'Liquidités' },
]
