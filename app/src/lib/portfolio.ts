import { EXPOSURES, regionOf } from '../data/exposure'
import type { AssetClass, Envelope, EnvelopeFilter, Position, Region } from '../types'

const sum = <T,>(items: T[], get: (item: T) => number) => items.reduce((total, item) => total + get(item), 0)

export const totalValue = (positions: Position[]) => sum(positions, (p) => p.value)

export const matchesFilter = (account: Envelope, filter: EnvelopeFilter) =>
  filter === 'ALL' || (filter === 'CTO_CRYPTO' ? account === 'CTO' || account === 'CRYPTO' : account === filter)

export const filterPositions = (positions: Position[], filter: EnvelopeFilter) =>
  positions.filter((p) => matchesFilter(p.envelope, filter))

/** Performance d'une ligne depuis l'achat ; null quand elle n'a pas de sens */
export const positionPerf = (p: Position): number | null =>
  p.assetClass === 'CASH' || p.cost <= 0 ? null : p.value / p.cost - 1

export function summarize(positions: Position[]) {
  const securities = positions.filter((p) => p.assetClass !== 'CASH')
  const invested = sum(securities, (p) => p.cost)
  const gain = sum(securities, (p) => p.value) - invested
  return {
    total: totalValue(positions),
    invested,
    gain,
    gainPct: invested > 0 ? gain / invested : null,
    cash: sum(positions, (p) => (p.assetClass === 'CASH' ? p.value : 0)),
  }
}

export interface Slice<K> {
  key: K
  value: number
  share: number
}

export function byClass(positions: Position[]): Slice<AssetClass>[] {
  const total = totalValue(positions)
  return (['ETF', 'STOCK', 'CRYPTO', 'CASH'] as const).map((key) => {
    const value = sum(positions.filter((p) => p.assetClass === key), (p) => p.value)
    return { key, value, share: total > 0 ? value / total : 0 }
  })
}

/** Exposition par pays, ETF décomposés ; parts rapportées à TOUTE la sélection, cash et crypto compris */
export function byCountry(positions: Position[]): Slice<string>[] {
  const total = totalValue(positions)
  const values = new Map<string, number>()
  for (const p of positions)
    if (p.exposure)
      for (const [country, weight] of Object.entries(EXPOSURES[p.exposure].weights))
        values.set(country, (values.get(country) ?? 0) + p.value * weight)
  return [...values]
    .filter(([, value]) => value > 0)
    .map(([key, value]) => ({ key, value, share: total > 0 ? value / total : 0 }))
    .sort((a, b) => b.value - a.value)
}

export function byRegion(positions: Position[]): Slice<Region>[] {
  const countries = byCountry(positions)
  return (['US', 'EUROPE', 'EMERGING', 'JAPAN', 'OTHER'] as const).map((key) => {
    const members = countries.filter((c) => regionOf(c.key) === key)
    return { key, value: sum(members, (c) => c.value), share: sum(members, (c) => c.share) }
  })
}
