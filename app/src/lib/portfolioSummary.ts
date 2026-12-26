import { CLASS_META, ENVELOPE_LABEL, REGION_LABEL } from '../data/positions'
import { EXPOSURES } from '../data/exposure'
import type { AssetClass, DcaMode, DcaPlan, Envelope, ExposureId, Position, Region } from '../types'
import { planContribution, type DcaLine } from './dca'
import { byClass, byRegion, positionPerf, summarize, totalValue, type Slice } from './portfolio'

export interface EtfOverlap {
  kind: 'same-index' | 'strong' | 'light'
  names: [string, string]
  /** Montant investi dans les mêmes pays par les deux ETF, en euros */
  amountEur: number
  /** Part du plus petit des deux ETF qui fait doublon */
  share: number
}

/** Photo chiffrée du portefeuille : sérialisable en JSON, sans identifiant personnel */
export interface PortfolioSummary {
  netWorthEur: number
  investedEur: number
  latentGainEur: number
  latentGainPct: number | null
  cashEur: number
  envelopes: (Slice<Envelope> & { label: string })[]
  assetClasses: (Slice<AssetClass> & { label: string })[]
  regions: (Slice<Region> & { label: string })[]
  positions: { name: string; envelope: string; assetClass: AssetClass; valueEur: number; weight: number; perf: number | null }[]
  etfOverlaps: EtfOverlap[]
  contribution: { amountEur: number; mode: DcaMode; lines: DcaLine[]; missingCashEur: number }
}

/**
 * Recouvrement estimé pays par pays : fiable pour de grands indices, qui détiennent
 * à peu près les mêmes sociétés dans un pays donné. À affiner avec les lignes réelles des fonds.
 */
export function detectOverlaps(positions: Position[]): EtfOverlap[] {
  const etfs = positions.filter((p) => p.assetClass === 'ETF' && p.value > 0 && p.exposure)
  const overlaps: EtfOverlap[] = []

  // Même nom sur deux comptes : une seule exposition, comptée une fois ensuite
  const groups = new Map<string, { name: string; value: number; exposure: ExposureId }>()
  for (const p of etfs) {
    const key = `${p.name.toLowerCase()}|${p.exposure}`
    const group = groups.get(key)
    if (group) {
      const amountEur = Math.min(group.value, p.value)
      overlaps.push({ kind: 'same-index', names: [p.name, p.name], amountEur, share: 1 })
      group.value += p.value
    } else groups.set(key, { name: p.name, value: p.value, exposure: p.exposure! })
  }

  const list = [...groups.values()]
  list.forEach((a, i) =>
    list.slice(i + 1).forEach((b) => {
      const wa = EXPOSURES[a.exposure].weights
      const wb = EXPOSURES[b.exposure].weights
      const amountEur = Object.keys(wa).reduce((sum, c) => sum + Math.min(a.value * wa[c], b.value * (wb[c] ?? 0)), 0)
      const share = amountEur / Math.min(a.value, b.value)
      if (share >= 0.01) overlaps.push({ kind: share >= 0.5 ? 'strong' : 'light', names: [a.name, b.name], amountEur, share })
    }),
  )
  return overlaps.sort((x, y) => y.amountEur - x.amountEur)
}

export function buildPortfolioSummary(positions: Position[], dca: DcaPlan, mode: DcaMode): PortfolioSummary {
  const { total, invested, gain, gainPct, cash } = summarize(positions)
  const share = (value: number) => (total > 0 ? value / total : 0)
  return {
    netWorthEur: total,
    investedEur: invested,
    latentGainEur: gain,
    latentGainPct: gainPct,
    cashEur: cash,
    envelopes: (Object.keys(ENVELOPE_LABEL) as Envelope[]).map((key) => {
      const value = totalValue(positions.filter((p) => p.envelope === key))
      return { key, label: ENVELOPE_LABEL[key], value, share: share(value) }
    }),
    assetClasses: byClass(positions).map((s) => ({ ...s, label: CLASS_META[s.key].label })),
    regions: byRegion(positions).map((s) => ({ ...s, label: REGION_LABEL[s.key] })),
    positions: [...positions]
      .sort((a, b) => b.value - a.value)
      .map((p) => ({
        name: p.name,
        envelope: ENVELOPE_LABEL[p.envelope],
        assetClass: p.assetClass,
        valueEur: p.value,
        weight: share(p.value),
        perf: positionPerf(p),
      })),
    etfOverlaps: detectOverlaps(positions),
    contribution: {
      amountEur: dca.amount,
      mode,
      lines: planContribution(dca, mode, positions),
      missingCashEur: Math.max(0, dca.amount - cash),
    },
  }
}
