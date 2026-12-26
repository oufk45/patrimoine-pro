import type { CSSProperties } from 'react'

interface Props {
  id: string
  label: string
  display: string
  value: number
  min: number
  max: number
  step?: number
  color?: string
  onChange: (value: number) => void
}

export function Slider({ id, label, display, value, min, max, step = 1, color = 'var(--color-ink)', onChange }: Props) {
  const style = { '--p': `${((value - min) / (max - min)) * 100}%`, '--track': color } as CSSProperties
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[15px] text-muted">
          {label}
        </label>
        <output htmlFor={id} className="text-[17px] font-semibold whitespace-nowrap tabular-nums">
          {display}
        </output>
      </div>
      <input
        id={id}
        className="slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        style={style}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
