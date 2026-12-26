import { CLASS_META } from '../../data/positions'
import type { Position } from '../../types'

/** Pastille de ligne, teintée par classe d'actifs */
export function Badge({ position }: { position: Position }) {
  const { color } = CLASS_META[position.assetClass]
  return (
    <span
      aria-hidden
      className="grid size-11 shrink-0 place-items-center rounded-full text-xs font-bold"
      style={{ background: `color-mix(in oklab, ${color} 26%, var(--color-pop))` }}
    >
      {position.tag}
    </span>
  )
}
