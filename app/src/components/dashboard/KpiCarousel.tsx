import { Layers, TrendingUp, Wallet } from 'lucide-react'
import { usePrivacy } from '../../context/PrivacyContext'
import { formatPct, formatSignedPct } from '../../lib/format'
import { summarize } from '../../lib/portfolio'
import type { Position } from '../../types'
import { Perf } from '../ui/Perf'

/** `positions` suit le filtre actif ; les liquidités restent celles de tout le patrimoine */
export function KpiCarousel({ positions, all }: { positions: Position[]; all: Position[] }) {
  const { eur } = usePrivacy()
  const { invested, gain, gainPct } = summarize(positions)
  const { cash, total } = summarize(all)
  const lines = positions.filter((p) => p.assetClass !== 'CASH').length

  // Au-delà de 10 000 €, les centimes ne tiennent plus dans une tuile
  const amount = (n: number, signed = false) => eur(n, { signed, round: Math.abs(n) >= 10_000 })
  const items = [
    {
      label: 'Plus-value',
      Icon: TrendingUp,
      value: gainPct === null ? '–' : amount(gain, true),
      note: gainPct === null ? 'Aucun titre' : <Perf value={gainPct}>{formatSignedPct(gainPct)}</Perf>,
    },
    { label: 'Investi (PRU)', Icon: Layers, value: amount(invested), note: lines > 1 ? `${lines} lignes` : `${lines} ligne` },
    { label: 'Liquidités', Icon: Wallet, value: amount(cash), note: `${formatPct(total > 0 ? cash / total : 0)} du total` },
  ]

  return (
    <ul aria-label="Indicateurs clés" className="grid grid-cols-3 gap-2">
      {items.map(({ label, Icon, value, note }) => (
        <li key={label} className="surface min-w-0 px-2.5 py-3.5 whitespace-nowrap max-[359px]:px-2">
          <Icon size={21} className="text-tint" aria-hidden />
          <p className="mt-2.5 text-[13px] text-muted">{label}</p>
          <p className="mt-0.5 text-[clamp(14px,4.3vw,18px)] font-semibold tracking-tight">{value}</p>
          <p className="mt-0.5 text-[13px] text-muted max-[359px]:text-[12px]">{note}</p>
        </li>
      ))}
    </ul>
  )
}
