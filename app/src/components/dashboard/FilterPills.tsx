import { FILTERS } from '../../data/positions'
import type { EnvelopeFilter } from '../../types'

export function FilterPills({ value, onChange }: { value: EnvelopeFilter; onChange: (f: EnvelopeFilter) => void }) {
  return (
    <div role="group" aria-label="Filtrer par enveloppe" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1">
      {FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          aria-pressed={f.id === value}
          onClick={() => onChange(f.id)}
          className={`min-h-11 shrink-0 rounded-full px-3.5 text-[15px] font-medium transition-colors ${
            f.id === value ? 'bg-primary text-on-primary' : 'bg-card text-ink'
          }`}
        >
          {f.label}
        </button>
      ))}
    </div>
  )
}
