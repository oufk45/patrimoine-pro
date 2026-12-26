import { useState } from 'react'
import { Cell, Pie, PieChart } from 'recharts'
import { usePrivacy } from '../../context/PrivacyContext'
import { CLASS_META } from '../../data/positions'
import { formatPct } from '../../lib/format'
import { byClass } from '../../lib/portfolio'
import type { AssetClass, Position } from '../../types'
import { Card } from '../ui/Card'
import { Segmented } from '../ui/Segmented'
import { GeographyView } from './GeographyView'

type View = 'class' | 'region'

function ClassView({ positions }: { positions: Position[] }) {
  const { eur } = usePrivacy()
  const [picked, setPicked] = useState<AssetClass | null>(null)
  const slices = byClass(positions)
  const shown = slices.filter((s) => s.value > 0)
  const active = shown.find((s) => s.key === picked) ?? shown.reduce((a, b) => (b.value > a.value ? b : a))

  return (
    <div className="flex items-center gap-3">
      <div className="relative size-32 shrink-0">
        <PieChart width={128} height={128}>
          <Pie
            data={shown}
            dataKey="value"
            nameKey="key"
            innerRadius={51}
            outerRadius={62}
            startAngle={90}
            endAngle={-270}
            paddingAngle={shown.length > 1 ? 2.5 : 0}
            cornerRadius={4}
            stroke="none"
            isAnimationActive={false}
            onMouseEnter={(_, i) => setPicked(shown[i].key)}
            onClick={(_, i) => setPicked(shown[i].key)}
          >
            {shown.map((s) => (
              <Cell key={s.key} fill={CLASS_META[s.key].color} opacity={s.key === active.key ? 1 : 0.55} />
            ))}
          </Pie>
        </PieChart>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-xl font-bold tracking-tight tabular-nums">{formatPct(active.share)}</span>
          <span className="text-[13px] text-muted">{CLASS_META[active.key].label}</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1">
        {slices.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              disabled={s.value === 0}
              onClick={() => setPicked(s.key)}
              className="flex min-h-11 w-full items-center gap-2 text-left disabled:opacity-60"
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: CLASS_META[s.key].color }} />
              <span className="flex-1 text-[14px] whitespace-nowrap">{CLASS_META[s.key].label}</span>
              <span className="text-[14px] font-semibold whitespace-nowrap tabular-nums">{eur(s.value, { round: true })}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function AllocationCard({ positions }: { positions: Position[] }) {
  const [view, setView] = useState<View>('region')
  return (
    <Card title="Répartition">
      <div className="mb-5">
        <Segmented
          label="Vue de la répartition"
          value={view}
          onChange={setView}
          options={[
            { id: 'class', label: 'Classe d\'actifs' },
            { id: 'region', label: 'Zone géographique' },
          ]}
        />
      </div>
      {view === 'class' ? <ClassView positions={positions} /> : <GeographyView positions={positions} />}
    </Card>
  )
}
