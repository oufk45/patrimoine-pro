import { useCallback, useState } from 'react'
import { DEFAULT_DCA_WEIGHTS } from '../data/positions'
import type { DcaMode, DcaPlan, EnvelopeFilter, FireInputs, Period, TabId, Theme } from '../types'

/** Réglages légers et sans valeur patrimoniale : les seuls à vivre dans LocalStorage */
export interface Preferences {
  theme: Theme
  hidden: boolean
  tab: TabId
  filter: EnvelopeFilter
  period: Period
  dca: DcaPlan
  dcaMode: DcaMode
  fire: FireInputs
  /** Dépenses mensuelles visées à la retraite, en euros */
  fireExpenses: number
}

const PREFIX = 'patrimoinepro:pref:'

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'dark',
  hidden: false,
  tab: 'home',
  filter: 'ALL',
  period: 'ALL',
  dca: { amount: 360, weights: DEFAULT_DCA_WEIGHTS },
  dcaMode: 'standard',
  fire: { monthly: 360, rate: 7, years: 20 },
  fireExpenses: 1500,
}

const within = (v: unknown, min: number, max: number) => typeof v === 'number' && v >= min && v <= max
const among = (...values: unknown[]) => (v: unknown) => values.includes(v)

const VALID: { [K in keyof Preferences]: (v: any) => boolean } = {
  theme: among('auto', 'light', 'dark'),
  hidden: (v) => typeof v === 'boolean',
  tab: among('home', 'budget', 'strategy', 'assistant'),
  filter: among('ALL', 'PEA', 'CTO_CRYPTO', 'CASH'),
  period: among('1M', '6M', '1Y', 'ALL'),
  dca: (v) =>
    within(v?.amount, 0, 1e9) &&
    typeof v.weights === 'object' &&
    v.weights !== null &&
    Object.values(v.weights).every((w) => Number.isInteger(w) && within(w, 0, 100)),
  dcaMode: among('standard', 'soft'),
  fireExpenses: (v) => within(v, 0, 1e6),
  fire: (v) => within(v?.monthly, 0, 3000) && within(v.rate, 0, 12) && Number.isInteger(v.years) && within(v.years, 1, 40),
}

export function readPreference<K extends keyof Preferences>(key: K): Preferences[K] {
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null')
    if (value !== null && VALID[key](value)) return value
  } catch {
    // Stockage refusé ou contenu abîmé : valeur par défaut
  }
  return DEFAULT_PREFERENCES[key]
}

export function usePreference<K extends keyof Preferences>(key: K) {
  const [value, setValue] = useState(() => readPreference(key))
  const update = useCallback(
    (next: Preferences[K]) => {
      setValue(next)
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(next))
      } catch {
        // La préférence vaut au moins pour cette session
      }
    },
    [key],
  )
  return [value, update] as const
}
