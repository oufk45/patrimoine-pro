import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState } from 'react'
import { usePrivacy } from '../../context/PrivacyContext'
import { ENVELOPE_LABEL } from '../../data/positions'
import { formatPct, formatSignedPct } from '../../lib/format'
import { positionPerf } from '../../lib/portfolio'
import type { Position } from '../../types'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { Perf } from '../ui/Perf'

type SortKey = 'value' | 'perf'
const SORTS: { id: SortKey; label: string }[] = [
  { id: 'value', label: 'Valeur' },
  { id: 'perf', label: 'Perf. %' },
]

interface Props {
  positions: Position[]
  /** Total du patrimoine, base du poids de chaque ligne */
  total: number
  onSelect: (id: string) => void
}

export function PositionList({ positions, total, onSelect }: Props) {
  const { eur } = usePrivacy()
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'value', desc: true })

  const metric = (p: Position) => (sort.key === 'value' ? p.value : positionPerf(p))
  const sorted = [...positions].sort((a, b) => {
    const x = metric(a)
    const y = metric(b)
    // Les lignes sans performance (liquidités) restent toujours en bas
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
    return sort.desc ? y - x : x - y
  })
  const Arrow = sort.desc ? ArrowDown : ArrowUp

  return (
    <Card
      title="Positions"
      action={
        <div role="group" aria-label="Trier les positions" className="flex gap-1">
          {SORTS.map((s) => {
            const active = s.id === sort.key
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                aria-label={`Trier par ${s.label}${active ? (sort.desc ? ', décroissant' : ', croissant') : ''}`}
                onClick={() => setSort({ key: s.id, desc: active ? !sort.desc : true })}
                className={`flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-medium ${active ? 'bg-raised text-ink' : 'text-muted'}`}
              >
                {s.label}
                {active && <Arrow size={14} aria-hidden />}
              </button>
            )
          })}
        </div>
      }
    >
      <ul className="rows rows-inset -mx-2 -my-2">
        {sorted.map((p) => {
          const perf = positionPerf(p)
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(p.id)}
                className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors active:bg-raised"
              >
                <Badge position={p} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{p.name}</span>
                  <span className="block text-[13px] text-muted tabular-nums">
                    {p.envelope === 'CASH' ? '' : `${ENVELOPE_LABEL[p.envelope]} · `}
                    {formatPct(total > 0 ? p.value / total : 0)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[15px] font-semibold tabular-nums">{eur(p.value)}</span>
                  <span className="block text-[13px] font-medium">
                    {perf === null ? (
                      <span className="text-muted">Disponible</span>
                    ) : (
                      <Perf value={perf}>{formatSignedPct(perf)}</Perf>
                    )}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
