import { memo, useMemo, useState, type MouseEvent, type PointerEvent } from 'react'
import { usePrivacy } from '../../context/PrivacyContext'
import { formatPct } from '../../lib/format'
import { COUNTRIES, MAP_HEIGHT, MAP_WIDTH, type CountryShape } from '../../lib/worldGeometry'

export interface Zone {
  key: string
  label: string
  value: number
  share: number
}

interface Props {
  /** Zone (pays ou région) à laquelle un pays appartient ; undefined = non exposé */
  zoneOf: (country: string) => Zone | undefined
  /** Plus forte part, qui prend la couleur la plus claire */
  max: number
  selected: string | null
  onSelect: (key: string | null) => void
  /** Agrandit la zone sélectionnée, l'Europe par défaut */
  zoomed: boolean
}

const ZOOM = 3.5
/** Tolérance au doigt autour des petits pays, en unités de la carte */
const TOUCH_RADIUS = 10

/** Racine carrée : garde visibles les petites expositions face aux États-Unis ou à la France */
const colorFor = (share: number, max: number) =>
  `color-mix(in oklab, var(--color-map-high) ${Math.round(Math.sqrt(share / max) * 100)}%, var(--color-map-low))`

/** Fond de carte mémoïsé : la sélection ne redessine que son contour */
const Countries = memo(function Countries({ zoneOf, max }: Pick<Props, 'zoneOf' | 'max'>) {
  return COUNTRIES.map((c) => {
    const zone = zoneOf(c.code)
    return (
      <path
        key={c.code}
        data-country={c.code}
        d={c.d}
        style={{ fill: zone ? colorFor(zone.share, max) : 'var(--color-map-empty)' }}
        stroke="var(--color-map-border)"
        strokeWidth={0.4}
        vectorEffect="non-scaling-stroke"
      />
    )
  })
})

export default function WorldMap({ zoneOf, max, selected, onSelect, zoomed }: Props) {
  const { eur } = usePrivacy()
  const [touched, setTouched] = useState<CountryShape | null>(null)

  // Un pays sans exposition peut être touché : il a sa bulle, mais pas de zone
  const members = useMemo(() => COUNTRIES.filter((c) => selected && zoneOf(c.code)?.key === selected), [selected, zoneOf])
  const touchedIsCurrent = touched && (selected ? zoneOf(touched.code)?.key === selected : !zoneOf(touched.code))
  const anchor = touchedIsCurrent ? touched : members[0]
  const zone = anchor && zoneOf(anchor.code)

  const focus = anchor?.center ?? COUNTRIES.find((c) => c.code === 'FR')!.center
  const clamp = (v: number, size: number) => Math.min(0, Math.max(size * (1 - ZOOM), size / 2 - v * ZOOM))
  const [tx, ty] = zoomed ? [clamp(focus[0], MAP_WIDTH), clamp(focus[1], MAP_HEIGHT)] : [0, 0]
  const scale = zoomed ? ZOOM : 1

  const pick = (country: CountryShape | undefined) => {
    setTouched(country ?? null)
    onSelect(country ? (zoneOf(country.code)?.key ?? null) : null)
  }
  const countryAt = (target: EventTarget) => {
    const code = (target as SVGElement).dataset?.country
    return code ? COUNTRIES.find((c) => c.code === code) : undefined
  }

  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const direct = countryAt(e.target)
    if (direct) return pick(direct)
    // Toucher dans l'océan : pays exposé le plus proche, s'il est vraiment à côté
    const box = e.currentTarget.getBoundingClientRect()
    const x = (((e.clientX - box.left) / box.width) * MAP_WIDTH - tx) / scale
    const y = (((e.clientY - box.top) / box.height) * MAP_HEIGHT - ty) / scale
    const near = COUNTRIES.filter((c) => zoneOf(c.code))
      .map((c) => ({ c, distance: Math.hypot(c.center[0] - x, c.center[1] - y) }))
      .sort((a, b) => a.distance - b.distance)[0]
    pick(near && near.distance * scale < TOUCH_RADIUS ? near.c : undefined)
  }
  const onHover = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const country = countryAt(e.target)
    if (country && country !== touched) pick(country)
  }

  const left = anchor ? ((anchor.center[0] * scale + tx) / MAP_WIDTH) * 100 : 0
  const top = anchor ? ((anchor.center[1] * scale + ty) / MAP_HEIGHT) * 100 : 0

  return (
    <div className="relative -mx-5">
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="img"
        aria-label="Carte du monde de votre exposition ; les mêmes données figurent dans la liste ci-dessous"
        className="block w-full touch-manipulation"
        onClick={onClick}
        onPointerMove={onHover}
      >
        <g style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})`, transition: 'transform 0.35s ease-out' }}>
          <Countries zoneOf={zoneOf} max={max} />
          {(members.length ? members : anchor ? [anchor] : []).map((c) => (
            <path key={c.code} d={c.d} fill="none" stroke="var(--color-ink)" strokeWidth={1.2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}
        </g>
      </svg>

      {anchor && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 rounded-xl bg-pop px-3 py-2 whitespace-nowrap shadow-lg ring-1 shadow-black/25 ring-line"
          style={{
            left: `${left}%`,
            top: `${top}%`,
            // Glisse vers l'intérieur près des bords, passe dessous quand il n'y a pas la place au-dessus
            transform: `translate(${-Math.min(94, Math.max(6, left))}%, ${top < 45 ? '14px' : 'calc(-100% - 14px)'})`,
          }}
        >
          <p className="text-[13px] text-muted">{zone?.label ?? anchor.name}</p>
          {zone ? (
            <p className="text-[15px] font-semibold tabular-nums">
              {eur(zone.value)} · {formatPct(zone.share, 2)}
            </p>
          ) : (
            <p className="text-[15px] font-semibold">Aucune exposition</p>
          )}
        </div>
      )}
    </div>
  )
}
