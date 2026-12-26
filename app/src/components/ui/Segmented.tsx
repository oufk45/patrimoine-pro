interface Props<T extends string> {
  label: string
  options: { id: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

/** Sélecteur compact à choix unique (périodes, vues, mode du formulaire) */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full bg-(--seg-track) p-0.5">
      {options.map((o) => {
        const active = o.id === value
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={`min-h-11 flex-auto rounded-full px-1 text-[14px] font-medium whitespace-nowrap min-[380px]:text-[15px] ${
              active ? 'bg-(--seg-thumb) text-ink shadow-(--seg-shadow)' : 'text-muted active:text-ink'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
