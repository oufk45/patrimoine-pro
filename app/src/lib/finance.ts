import type { DcaPlan, FireInputs, Position } from '../types'

/** Répartit un total entier au prorata des poids, sans perdre d'unité (plus forts restes) */
export function distribute(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  const exact = weights.map((w) => (sum > 0 ? (total * w) / sum : total / weights.length))
  const result = exact.map(Math.floor)
  const order = exact.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest)
  const missing = total - result.reduce((a, b) => a + b, 0)
  for (let k = 0; k < missing; k++) result[order[k % order.length].i]++
  return result
}

/** Aligne le plan sur les ETF PEA réellement détenus, total ramené à 100 % */
export function syncPlan(plan: DcaPlan, positions: Position[]): DcaPlan {
  const ids = positions.filter((p) => p.envelope === 'PEA' && p.assetClass === 'ETF').map((p) => p.id)
  if (!ids.length) return { ...plan, weights: {} }
  const parts = distribute(100, ids.map((id) => plan.weights[id] ?? 0))
  return { ...plan, weights: Object.fromEntries(ids.map((id, i) => [id, parts[i]])) }
}

/** Fixe un poids et ajuste les autres proportionnellement pour rester à 100 % */
export function rebalance(weights: DcaPlan['weights'], id: string, value: number): DcaPlan['weights'] {
  const others = Object.keys(weights).filter((k) => k !== id)
  if (!others.length) return { [id]: 100 }
  const parts = distribute(100 - value, others.map((k) => weights[k]))
  const next = { ...weights, [id]: value }
  others.forEach((k, i) => (next[k] = parts[i]))
  return next
}

/** Montants par ETF, au centime près, dont la somme vaut exactement le versement */
export function allocate(plan: DcaPlan): Record<string, number> {
  const ids = Object.keys(plan.weights)
  if (!ids.length) return {}
  const cents = distribute(Math.round(plan.amount * 100), ids.map((id) => plan.weights[id]))
  return Object.fromEntries(ids.map((id, i) => [id, cents[i] / 100]))
}

/** Règle des 4 % : 25 fois les dépenses annuelles */
export const fireTarget = (monthlyExpenses: number) => (monthlyExpenses * 12) / 0.04

/** Nombre de mois pour atteindre la cible ; null au-delà de 80 ans */
export function monthsToTarget(start: number, monthly: number, rate: number, target: number): number | null {
  const r = (1 + rate / 100) ** (1 / 12) - 1
  let capital = start
  for (let month = 0; month <= 960; month++) {
    if (capital >= target) return month
    capital = capital * (1 + r) + monthly
  }
  return null
}

export interface FirePoint {
  year: number
  capital: number
  paid: number
}

/** Capitalisation mensuelle, versement en fin de mois */
export function projectFire(start: number, { monthly, rate, years }: FireInputs): FirePoint[] {
  const r = (1 + rate / 100) ** (1 / 12) - 1
  const points: FirePoint[] = [{ year: 0, capital: start, paid: start }]
  let capital = start
  for (let month = 1; month <= years * 12; month++) {
    capital = capital * (1 + r) + monthly
    if (month % 12 === 0) points.push({ year: month / 12, capital, paid: start + monthly * month })
  }
  return points
}
