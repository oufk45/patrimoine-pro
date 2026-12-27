import { ChevronLeft, ChevronRight } from 'lucide-react'
import { usePrivacy } from '../../context/PrivacyContext'
import { monthLabel, shiftMonth, summarizeMonth } from '../../lib/budget'
import type { BudgetMonth } from '../../types'

interface Props {
  month: string
  /** Bornes de navigation, incluses */
  first: string
  last: string
  data: BudgetMonth
  onMonth: (month: string) => void
}

const ARROW = 'grid size-11 place-items-center rounded-full bg-raised active:opacity-80 disabled:opacity-30'

/** Où part le revenu du mois, et surtout ce qu'il en restera */
export function MonthCard({ month, first, last, data, onMonth }: Props) {
  const { eur } = usePrivacy()
  const s = summarizeMonth(data)
  const short = s.free < 0
  const parts = [
    { label: 'Charges payées', value: s.paidBills, color: 'var(--color-etf)' },
    { label: 'Charges à payer', value: s.dueBills, color: 'var(--color-stock)' },
    { label: 'Épargne', value: s.saving, color: 'var(--color-crypto)' },
    { label: short ? 'Manque' : 'Libre', value: Math.abs(s.free), color: short ? 'var(--color-loss)' : 'var(--color-gain)' },
  ]
  // En dépassement, le manque est déjà compris dans les charges : il n'a pas de part à lui
  const bar = parts.slice(0, short ? 3 : 4).filter((p) => p.value > 0)

  return (
    <section className="surface p-5">
      <div className="-mx-1 flex items-center justify-between gap-2">
        <button type="button" aria-label="Mois précédent" disabled={month <= first} onClick={() => onMonth(shiftMonth(month, -1))} className={ARROW}>
          <ChevronLeft size={20} aria-hidden />
        </button>
        <h2 aria-live="polite" className="text-[17px] font-semibold first-letter:uppercase">
          {monthLabel(month)}
        </h2>
        <button type="button" aria-label="Mois suivant" disabled={month >= last} onClick={() => onMonth(shiftMonth(month, 1))} className={ARROW}>
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>

      <p className="mt-4 text-[15px] text-muted">{short ? 'Il manquera, une fois tout payé' : 'Il restera, une fois tout payé'}</p>
      <p className={`mt-1 text-[clamp(36px,11vw,48px)] leading-tight font-bold tracking-tight whitespace-nowrap ${short ? 'text-loss' : ''}`}>
        {eur(Math.abs(s.free))}
      </p>

      <div aria-hidden className="mt-4 flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-line">
        {bar.map((p) => (
          <span key={p.label} className="min-w-1 transition-[flex-grow] duration-300" style={{ flex: `${p.value} 0 0`, background: p.color }} />
        ))}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3">
        {parts.map((p) => (
          <div key={p.label}>
            <dt className="flex items-center gap-2 text-[13px] text-muted">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
              {p.label}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold">{eur(p.value)}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-4 flex justify-between gap-3 rounded-2xl bg-bg/60 p-4">
        <div>
          <dt className="text-[13px] text-muted">Reste disponible</dt>
          <dd className="mt-0.5 text-lg font-semibold">{eur(s.available)}</dd>
        </div>
        <div className="text-right">
          <dt className="text-[13px] text-muted">Encore à sortir</dt>
          <dd className="mt-0.5 text-lg font-semibold">{eur(s.toPay)}</dd>
        </div>
      </dl>
    </section>
  )
}
