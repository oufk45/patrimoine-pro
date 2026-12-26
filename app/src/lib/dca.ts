import type { DcaMode, DcaPlan, Position } from '../types'
import { allocate, distribute } from './finance'

export interface DcaLine {
  id: string
  name: string
  /** Cible du plan et poids actuel parmi les ETF du plan, en parts de 1 */
  target: number
  current: number
  amount: number
  /** Écart avec la répartition standard, en euros */
  shift: number
}

/** Part du versement guidée par le retard ; le reste suit les cibles. 0 = standard, 1 = rattrapage complet */
const TILT = 0.3

/**
 * Standard : montant × cible.
 * Rééquilibrage doux : 70 % selon les cibles, 30 % selon ce qui manque à chaque
 * ETF pour atteindre sa cible après versement. Rien n'est jamais vendu.
 */
export function planContribution(plan: DcaPlan, mode: DcaMode, positions: Position[]): DcaLine[] {
  const lines = positions.filter((p) => plan.weights[p.id] !== undefined)
  if (!lines.length) return []
  const held = lines.reduce((sum, p) => sum + p.value, 0)
  const standard = allocate(plan)
  const targets = lines.map((p) => plan.weights[p.id] / 100)

  const missing = lines.map((p, i) => Math.max(0, targets[i] * (held + plan.amount) - p.value))
  const totalMissing = missing.reduce((a, b) => a + b, 0)
  const blend = targets.map((t, i) => (totalMissing > 0 ? (1 - TILT) * t + TILT * (missing[i] / totalMissing) : t))
  const soft = distribute(Math.round(plan.amount * 100), blend).map((c) => c / 100)

  return lines.map((p, i) => {
    const amount = mode === 'soft' ? soft[i] : standard[p.id]
    return {
      id: p.id,
      name: p.name,
      target: targets[i],
      current: held > 0 ? p.value / held : 0,
      amount,
      shift: Math.round((amount - standard[p.id]) * 100) / 100,
    }
  })
}
