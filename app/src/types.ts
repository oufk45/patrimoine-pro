export type Envelope = 'PEA' | 'CTO' | 'CRYPTO' | 'CASH'
export type AssetClass = 'ETF' | 'STOCK' | 'CRYPTO' | 'CASH'
export type Region = 'US' | 'EUROPE' | 'EMERGING' | 'JAPAN' | 'OTHER'

/** Profil de répartition par pays d'un support */
export type ExposureId =
  | 'US'
  | 'WORLD'
  | 'EUROPE'
  | 'EMERGING'
  | 'JAPAN'
  | 'FRANCE'
  | 'GERMANY'
  | 'UK'
  | 'SWITZERLAND'
  | 'NETHERLANDS'
  | 'OTHER'

export type EnvelopeFilter = 'ALL' | 'PEA' | 'CTO_CRYPTO' | 'CASH'
export type Period = '1M' | '6M' | '1Y' | 'ALL'
export type Theme = 'auto' | 'light' | 'dark'
export type TabId = 'home' | 'budget' | 'strategy' | 'assistant'

export interface Position {
  id: string
  name: string
  /** Sigle affiché dans le badge de la ligne */
  tag: string
  envelope: Envelope
  assetClass: AssetClass
  /** Valeur actuelle, en euros */
  value: number
  /** Montant total investi, en euros (égal à la valeur pour les liquidités) */
  cost: number
  /** Profil géographique (voir data/exposure.ts). Absent = hors zones (crypto, cash) */
  exposure?: ExposureId
}

export type OperationType = 'deposit' | 'valuation'

/**
 * Écriture du journal.
 * - `deposit` : `amountEur` s'ajoute à la valeur ET au montant investi
 * - `valuation` : `amountEur` est la valeur totale constatée à cette date
 */
export interface Operation {
  id: string
  /** Horodatage ISO 8601 en UTC */
  date: string
  type: OperationType
  account: Envelope
  assetId: string
  amountEur: number
  note?: string
}

/** Tout ce qui est persisté : cache des positions + journal qui les explique */
export interface Portfolio {
  positions: Position[]
  operations: Operation[]
}

/** Modification atomique du portefeuille : tout est enregistré, ou rien */
export interface PortfolioChange {
  /** Nouvelles lignes ; leur valeur vient des opérations jointes */
  create?: Omit<Position, 'value'>[]
  /** Corrections du montant investi, sans effet sur la valeur */
  costs?: { assetId: string; cost: number }[]
  operations?: Operation[]
  /** `purgeHistory` efface aussi le journal de la ligne (erreur de saisie) */
  remove?: { assetId: string; purgeHistory: boolean }
}

export interface SeriesPoint {
  date: number
  value: number
}

export interface DcaPlan {
  amount: number
  /** Pondérations entières par identifiant d'ETF, total 100 */
  weights: Record<string, number>
}

/** Calcul du versement : selon les cibles, ou en favorisant les ETF en retard */
export type DcaMode = 'standard' | 'soft'

export interface FireInputs {
  monthly: number
  rate: number
  years: number
}

/** Ligne d'un mois : revenu ou charge */
export interface BudgetLine {
  id: string
  name: string
  amount: number
  /** Charge réglée ce mois-ci */
  paid?: boolean
  /** Argent mis de côté plutôt que dépensé */
  saving?: boolean
  /** Ponctuelle : repart à zéro le mois suivant */
  once?: boolean
}

export interface BudgetMonth {
  incomes: BudgetLine[]
  charges: BudgetLine[]
}

/** Somme prêtée par un proche, à lui rendre */
export interface Debt {
  id: string
  name: string
  amount: number
  repaid: number
}

export interface Budget {
  version: 1
  /** Par mois « AAAA-MM » */
  months: Record<string, BudgetMonth>
  debts: Debt[]
}

/** Ce que le formulaire du budget modifie ; sans `id`, une création */
export type BudgetTarget = { type: keyof BudgetMonth | 'debts'; id?: string }

export type MessageBlock =
  | { type: 'text'; text: string }
  | { type: 'rows'; rows: { label: string; value: string; share?: number }[] }

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  blocks: MessageBlock[]
}

/** `targetId` : ligne existante, ou modèle du catalogue en mode `create` */
export type EditMode = 'update' | 'contribution' | 'create'

export type SheetState =
  | { kind: 'detail'; positionId: string }
  | { kind: 'edit'; mode: EditMode; targetId?: string }
  | { kind: 'plan' }
  | { kind: 'data' }
  | { kind: 'budget'; target: BudgetTarget }
