import { Check, ChevronRight, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { MonthCard } from '../components/budget/MonthCard'
import { Card } from '../components/ui/Card'
import { usePrivacy } from '../context/PrivacyContext'
import { isEmptyBudget, monthKey, monthOf, remaining, shiftMonth, totalRemaining } from '../lib/budget'
import type { Budget, BudgetLine, BudgetTarget } from '../types'

interface Props {
  budget: Budget
  month: string
  onMonth: (month: string) => void
  onPaid: (id: string, paid: boolean) => void
  onEdit: (target: BudgetTarget) => void
  onImport: () => void
}

const Tick = ({ on }: { on: boolean }) => (
  <span aria-hidden className={`grid size-7 place-items-center rounded-full ${on ? 'bg-gain text-bg' : 'border-[1.5px] border-muted'}`}>
    {on && <Check size={17} style={{ strokeWidth: 3 }} />}
  </span>
)

export function BudgetTab({ budget, month, onMonth, onPaid, onEdit, onImport }: Props) {
  const { eur } = usePrivacy()

  if (isEmptyBudget(budget))
    return (
      <section className="surface p-5">
        <h2 className="text-lg font-semibold tracking-tight">Votre budget du mois</h2>
        <p className="mt-1.5 text-[15px] text-muted">
          Notez vos revenus et vos charges une fois : chaque mois les reprend, prêts à cocher, et vous dit ce qu'il restera.
        </p>
        <button type="button" onClick={() => onEdit({ type: 'incomes' })} className="mt-5 min-h-13 w-full rounded-2xl bg-primary font-semibold text-on-primary active:opacity-80">
          Ajouter mon revenu
        </button>
        <button type="button" onClick={onImport} className="mt-3 min-h-13 w-full rounded-2xl bg-raised font-semibold active:opacity-80">
          Importer un fichier
        </button>
      </section>
    )

  const data = monthOf(budget, month)
  const current = monthKey()
  const first = Object.keys(budget.months).reduce((a, b) => (a < b ? a : b), current)
  const active = data.charges.filter((c) => c.amount > 0)
  const idle = data.charges.filter((c) => c.amount === 0)
  const done = active.filter((c) => c.paid).length
  const owed = totalRemaining(budget.debts)

  const add = (type: BudgetTarget['type'], label: string) => (
    <button type="button" aria-label={label} onClick={() => onEdit({ type })} className="-my-1.5 grid size-11 shrink-0 place-items-center rounded-full bg-raised active:opacity-80">
      <Plus size={20} aria-hidden />
    </button>
  )
  const name = (line: BudgetLine, note?: ReactNode) => (
    <span className="min-w-0 flex-1">
      <span className="block text-[17px] font-medium break-words">{line.name}</span>
      {note && <span className="block text-[13px] text-muted">{note}</span>}
    </span>
  )
  const note = (l: BudgetLine) => [l.saving && 'Épargne', l.once && 'Ce mois-ci seulement'].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-3">
      <MonthCard month={month} first={first} last={shiftMonth(current, 1)} data={data} onMonth={onMonth} />

      <Card title="Charges" action={add('charges', 'Ajouter une charge')}>
        {active.length > 0 && (
          <p className="-mt-3 mb-2 text-[15px] text-muted">
            {done === active.length ? 'Tout est payé' : `${done} sur ${active.length} payée${done > 1 ? 's' : ''}`}
          </p>
        )}
        <ul className="rows -mx-2 [--inset:48px]">
          {active.map((c) => (
            <li key={c.id} className="flex items-center">
              <button
                type="button"
                role="checkbox"
                aria-checked={!!c.paid}
                aria-label={`${c.name} payé`}
                onClick={() => onPaid(c.id, !c.paid)}
                className="grid h-14 w-12 shrink-0 place-items-center active:opacity-60"
              >
                <Tick on={!!c.paid} />
              </button>
              <button type="button" onClick={() => onEdit({ type: 'charges', id: c.id })} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pr-2 text-left active:opacity-60">
                {name(c, note(c))}
                <span className={`shrink-0 text-[17px] font-semibold ${c.paid ? 'text-muted' : ''}`}>{eur(c.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
        {!data.charges.length && <p className="text-[15px] text-muted">Ajoutez votre loyer, vos abonnements, votre épargne.</p>}
        {idle.length > 0 && (
          <div className={active.length ? 'mt-4' : ''}>
            <h3 className="text-[13px] text-muted">Rien de prévu ce mois-ci</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {idle.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => onEdit({ type: 'charges', id: c.id })} className="flex min-h-11 items-center gap-1.5 rounded-full bg-raised px-3.5 text-[15px] active:opacity-80">
                    <Plus size={16} aria-hidden /> {c.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card title="Revenus" action={add('incomes', 'Ajouter un revenu')}>
        <ul className="rows">
          {data.incomes.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => onEdit({ type: 'incomes', id: l.id })} className="flex min-h-13 w-full items-center gap-3 py-2 text-left active:opacity-60">
                {name(l, note(l))}
                <span className={`shrink-0 text-[17px] font-semibold ${l.amount ? '' : 'text-muted'}`}>{eur(l.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
        {!data.incomes.length && <p className="text-[15px] text-muted">Ajoutez votre salaire pour savoir ce qu'il restera.</p>}
      </Card>

      <Card title="À rendre" action={add('debts', 'Ajouter une somme à rendre')}>
        {budget.debts.length > 0 ? (
          <>
            <p className="-mt-3 mb-2 text-[15px] text-muted">
              {owed > 0 ? (
                <>
                  Encore <span className="font-semibold text-ink">{eur(owed)}</span> au total
                </>
              ) : (
                'Tout est rendu'
              )}
            </p>
            <ul className="rows">
              {budget.debts.map((d) => {
                const left = remaining(d)
                return (
                  <li key={d.id}>
                    <button type="button" onClick={() => onEdit({ type: 'debts', id: d.id })} className="block w-full py-3 text-left active:opacity-60">
                      <span className="flex items-center gap-3">
                        <span className="min-w-0 flex-1 text-[17px] font-medium break-words">{d.name}</span>
                        {left > 0 ? (
                          <span className="text-[17px] font-semibold">{eur(left)}</span>
                        ) : (
                          <span className="flex items-center gap-1 text-[15px] font-semibold text-gain">
                            <Check size={17} style={{ strokeWidth: 3 }} aria-hidden /> Rendu
                          </span>
                        )}
                        <ChevronRight size={18} className="-ml-1.5 text-muted" aria-hidden />
                      </span>
                      {left > 0 && d.repaid > 0 && (
                        <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line">
                          <span className="block h-full rounded-full bg-gain" style={{ width: `${(d.repaid / d.amount) * 100}%` }} />
                        </span>
                      )}
                      {d.repaid > 0 && (
                        <span className="mt-1 block text-[13px] text-muted">
                          {eur(d.repaid)} rendus sur {eur(d.amount)}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <p className="text-[15px] text-muted">Gardez ici ce que vous devez à vos proches.</p>
        )}
      </Card>
    </div>
  )
}
