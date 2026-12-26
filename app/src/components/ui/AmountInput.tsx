interface Props {
  id: string
  value: string
  placeholder?: string
  /** Nom lu par VoiceOver quand le champ n'a pas de <label> visible */
  label?: string
  disabled?: boolean
  invalid?: boolean
  onChange: (value: string) => void
}

export function AmountInput({ id, value, placeholder = '0,00', label, disabled, invalid, onChange }: Props) {
  return (
    <div className="relative">
      <input
        id={id}
        aria-label={label}
        aria-invalid={invalid}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-16 w-full rounded-2xl bg-bg pr-12 pl-4 text-2xl font-semibold tabular-nums placeholder:text-muted/60"
      />
      <span aria-hidden className="absolute top-4 right-4 text-2xl text-muted">
        €
      </span>
    </div>
  )
}
