import type { Envelope, EnvelopeFilter, Operation, Period, Portfolio, PortfolioChange, Position, SeriesPoint } from '../types'
import { matchesFilter, summarize, totalValue } from './portfolio'

const DAY = 86_400_000
const PERIOD_DAYS: Record<Exclude<Period, 'ALL'>, number> = { '1M': 30, '6M': 182, '1Y': 365 }

export const cents = (n: number) => Math.round(n * 100) / 100
const time = (op: Operation) => Date.parse(op.date)
/** Tri stable : à date égale, l'ordre de saisie est conservé */
const chronological = (operations: Operation[]) => [...operations].sort((a, b) => time(a) - time(b))
const applyTo = (value: number, op: Operation) => cents(op.type === 'deposit' ? value + op.amountEur : op.amountEur)

/** `crypto.randomUUID` exige HTTPS ; ceci marche aussi en développement sur le réseau local */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')

export function newOperation(
  type: Operation['type'],
  asset: { id: string; envelope: Envelope },
  amountEur: number,
  note = '',
  date = new Date().toISOString(),
): Operation {
  const op: Operation = { id: newId(), date, type, account: asset.envelope, assetId: asset.id, amountEur: cents(amountEur) }
  return note.trim() ? { ...op, note: note.trim() } : op
}

/** Valeur de chaque ligne en rejouant tout le journal */
export function replay(operations: Operation[]): Map<string, number> {
  const values = new Map<string, number>()
  for (const op of chronological(operations)) values.set(op.assetId, applyTo(values.get(op.assetId) ?? 0, op))
  return values
}

/** Donne un point de départ aux lignes sans aucune écriture */
export function ensureOpening({ positions, operations }: Portfolio, date: string): Portfolio {
  const known = new Set(operations.map((op) => op.assetId))
  const missing = positions.filter((p) => !known.has(p.id))
  return {
    positions,
    operations: [
      ...operations,
      ...missing.map((p) => ({ ...newOperation('valuation', p, p.value, 'Ouverture du suivi', date), id: `opening-${p.id}` })),
    ],
  }
}

/** Réducteur pur, partagé par toutes les implémentations du dépôt */
export function applyChange(portfolio: Portfolio, change: PortfolioChange): Portfolio {
  // Horloge reculée : une écriture ne passe jamais avant la précédente de la même ligne,
  // sinon le journal rejoué ne redonnerait plus la valeur en cache
  const inOrder = (op: Operation): Operation => {
    const last = portfolio.operations.reduce((max, o) => (o.assetId === op.assetId ? Math.max(max, time(o)) : max), 0)
    return time(op) < last ? { ...op, date: new Date(last).toISOString() } : op
  }
  const added = (change.operations ?? []).map(inOrder)
  const positions = [...portfolio.positions, ...(change.create ?? []).map((p): Position => ({ ...p, value: 0 }))].map((p) => ({ ...p }))
  const byId = new Map(positions.map((p) => [p.id, p]))
  if (byId.size !== positions.length) throw new Error('Cette ligne existe déjà.')

  for (const { assetId, cost } of change.costs ?? []) {
    const p = byId.get(assetId)
    if (p) p.cost = cents(cost)
  }
  for (const op of added) {
    const p = byId.get(op.assetId)
    if (!p) throw new Error('Cette ligne n\'existe plus.')
    p.value = applyTo(p.value, op)
    if (op.type === 'deposit') p.cost = cents(p.cost + op.amountEur)
    // Les liquidités ne « performent » pas : investi = solde
    if (p.assetClass === 'CASH') p.cost = p.value
  }

  const { remove } = change
  if (!remove) return { positions, operations: [...portfolio.operations, ...added] }

  const removed = byId.get(remove.assetId)
  const operations = [...portfolio.operations, ...added]
  return {
    positions: positions.filter((p) => p.id !== remove.assetId),
    operations: remove.purgeHistory
      ? operations.filter((op) => op.assetId !== remove.assetId)
      : removed
        ? [...operations, inOrder(newOperation('valuation', removed, 0, 'Ligne clôturée'))]
        : operations,
  }
}

/** Série du graphique : un point par date du journal, plus le début de période et maintenant */
export function buildSeries(portfolio: Portfolio, filter: EnvelopeFilter, period: Period, now: number) {
  const ops = chronological(portfolio.operations.filter((op) => matchesFilter(op.account, filter)))
  const current = totalValue(portfolio.positions.filter((p) => matchesFilter(p.envelope, filter)))
  const windowStart = period === 'ALL' ? -Infinity : now - PERIOD_DAYS[period] * DAY
  // Historique vide : on part de la valeur actuelle
  const trackedSince = ops.length ? Math.min(time(ops[0]), now) : now

  const values = new Map<string, number>()
  let total = 0
  let opening: number | null = null
  const points: SeriesPoint[] = []
  ops.forEach((op, i) => {
    if (opening === null && time(op) > windowStart && trackedSince <= windowStart) opening = total
    const before = values.get(op.assetId) ?? 0
    const after = applyTo(before, op)
    values.set(op.assetId, after)
    total = cents(total + after - before)
    const isLastOfDate = i === ops.length - 1 || time(ops[i + 1]) > time(op)
    if (isLastOfDate && time(op) > windowStart && time(op) < now) points.push({ date: time(op), value: total })
  })
  if (trackedSince <= windowStart) points.unshift({ date: windowStart, value: opening ?? total })
  if (!points.length) points.push({ date: now - 60_000, value: current })
  points.push({ date: now, value: cents(current) })

  return { points, start: points[0].date, truncated: trackedSince > windowStart, trackedSince, snapshots: new Set(ops.map(time)).size }
}

/**
 * Performance nette des versements : un apport n'est pas un gain.
 * « Tout » = plus-value latente depuis l'achat. Sinon, gain depuis le début de la
 * période, ou depuis la première écriture de la ligne si elle est plus récente.
 */
export function periodPerformance(portfolio: Portfolio, filter: EnvelopeFilter, period: Period, now: number) {
  const positions = portfolio.positions.filter((p) => matchesFilter(p.envelope, filter) && p.assetClass !== 'CASH')
  if (!positions.length) return { gain: 0, pct: null }
  if (period === 'ALL') {
    const { gain, gainPct } = summarize(positions)
    return { gain: cents(gain), pct: gainPct }
  }
  const from = now - PERIOD_DAYS[period] * DAY
  let gain = 0
  let base = 0
  for (const p of positions) {
    const ops = chronological(portfolio.operations.filter((op) => op.assetId === p.id))
    let start: number | null = null
    let deposits = 0
    for (const op of ops) {
      if (time(op) <= from) start = applyTo(start ?? 0, op)
      else if (start === null && op.type === 'valuation') start = op.amountEur
      else if (op.type === 'deposit') deposits += op.amountEur
    }
    const invested = ops.length ? (start ?? 0) + deposits : p.value
    gain += p.value - invested
    base += invested
  }
  return { gain: cents(gain), pct: base > 0 ? gain / base : null }
}
