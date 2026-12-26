import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { usePrivacy } from '../../context/PrivacyContext'
import { countryName, regionOf } from '../../data/exposure'
import { REGION_LABEL } from '../../data/positions'
import { formatPct } from '../../lib/format'
import { byCountry, byRegion } from '../../lib/portfolio'
import type { Position } from '../../types'
import { Segmented } from '../ui/Segmented'
import type { Zone } from './WorldMap'

// La cartographie (d3-geo + atlas) ne se charge qu'à l'ouverture de cette vue
const WorldMap = lazy(() => import('./WorldMap'))

type Level = 'country' | 'region'
const COLLAPSED = 6

export function GeographyView({ positions }: { positions: Position[] }) {
  const { eur } = usePrivacy()
  const [level, setLevel] = useState<Level>('country')
  const [selected, setSelected] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [zoomed, setZoomed] = useState(false)

  const zones = useMemo<Zone[]>(
    () =>
      level === 'country'
        ? byCountry(positions).map((s) => ({ ...s, label: countryName(s.key) }))
        : byRegion(positions)
            .filter((s) => s.value > 0)
            .sort((a, b) => b.value - a.value)
            .map((s) => ({ ...s, label: REGION_LABEL[s.key] })),
    [positions, level],
  )
  const byKey = useMemo(() => new Map(zones.map((z) => [z.key, z])), [zones])
  const zoneOf = useCallback(
    (country: string) => byKey.get(level === 'country' ? country : (regionOf(country) ?? '')),
    [byKey, level],
  )

  if (!zones.length)
    return <p className="py-10 text-center text-[15px] text-muted">Aucun titre rattaché à un pays dans cette sélection.</p>

  const max = Math.max(...zones.map((z) => z.share))
  const visible = expanded ? zones : zones.slice(0, COLLAPSED)
  const unlocated = 1 - zones.reduce((sum, z) => sum + z.share, 0)

  return (
    <div>
      <Suspense fallback={<div className="-mx-5 aspect-[13/6]" />}>
        <WorldMap zoneOf={zoneOf} max={max} selected={selected} onSelect={setSelected} zoomed={zoomed} />
      </Suspense>
      <div className="mt-1 flex items-center gap-2 text-[13px] text-muted">
        <button type="button" aria-pressed={zoomed} onClick={() => setZoomed((z) => !z)} className="-ml-1 mr-auto min-h-11 px-1 text-[15px] font-medium text-tint">
          {zoomed ? 'Monde entier' : 'Agrandir'}
        </button>
        <span>0 %</span>
        <span className="h-2 w-20 rounded-full bg-linear-to-r from-map-low to-map-high" />
        <span>{formatPct(max)}</span>
      </div>

      <div className="mt-4 mb-2">
        <Segmented
          label="Détail de la carte"
          value={level}
          onChange={(l) => {
            setLevel(l)
            setSelected(null)
          }}
          options={[
            { id: 'country', label: 'Par pays' },
            { id: 'region', label: 'Par région' },
          ]}
        />
      </div>

      <ul className="-mx-2">
        {visible.map((z) => (
          <li key={z.key}>
            <button
              type="button"
              aria-pressed={z.key === selected}
              onClick={() => setSelected(z.key === selected ? null : z.key)}
              className={`block min-h-11 w-full rounded-xl px-2 py-2 text-left transition-colors ${z.key === selected ? 'bg-raised' : ''}`}
            >
              <span className="flex items-baseline gap-3 text-[15px]">
                <span className="min-w-0 flex-1 truncate">{z.label}</span>
                <span className="text-[13px] text-muted tabular-nums">{eur(z.value)}</span>
                <span className="w-16 text-right font-semibold tabular-nums">{formatPct(z.share, 2)}</span>
              </span>
              <span className="mt-2 block h-1 overflow-hidden rounded-full bg-line/60">
                <span className="block h-full min-w-0.5 rounded-full bg-etf" style={{ width: `${(z.share / max) * 100}%` }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {zones.length > COLLAPSED && (
        <button type="button" onClick={() => setExpanded((e) => !e)} className="min-h-11 w-full text-[15px] font-medium text-muted active:text-ink">
          {expanded ? 'Réduire la liste' : `Voir les ${zones.length} pays`}
        </button>
      )}
      <p className="mt-2 text-[13px] text-muted">
        {unlocated > 0.0005 && `Crypto et liquidités, sans pays : ${formatPct(unlocated)}. `}
        ETF décomposés approximativement ; actions classées par siège social.
      </p>
    </div>
  )
}
