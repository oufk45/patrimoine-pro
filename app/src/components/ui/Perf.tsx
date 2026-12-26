import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'

/** Variation : la flèche double la couleur, qui n'est jamais seule à porter le sens */
export function Perf({ value, children }: { value: number; children: ReactNode }) {
  const Icon = value < 0 ? ArrowDownRight : value > 0 ? ArrowUpRight : ArrowRight
  const color = value < 0 ? 'text-loss' : value > 0 ? 'text-gain' : 'text-muted'
  return (
    <span className={`inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums ${color}`}>
      <Icon size={15} strokeWidth={2.5} aria-hidden />
      {children}
    </span>
  )
}
