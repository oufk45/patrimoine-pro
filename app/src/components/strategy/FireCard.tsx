import { useState } from 'react'
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { usePrivacy } from '../../context/PrivacyContext'
import { fireTarget, monthsToTarget, projectFire, type FirePoint } from '../../lib/finance'
import { parseAmount } from '../../lib/format'
import type { FireInputs } from '../../types'
import { AmountInput } from '../ui/AmountInput'
import { Card } from '../ui/Card'
import { Slider } from '../ui/Slider'

const years = (n: number) => `${n} an${n > 1 ? 's' : ''}`

function FireTooltip({ active, payload }: { active?: boolean; payload?: { payload: FirePoint }[] }) {
  const { eur } = usePrivacy()
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-xl bg-pop px-3 py-2 text-[13px] text-muted shadow-lg ring-1 shadow-black/25 ring-line">
      <p>{p.year === 0 ? 'Aujourd\'hui' : `Dans ${years(p.year)}`}</p>
      <p className="text-[15px] font-semibold text-ink tabular-nums">{eur(p.capital, { round: true })}</p>
      <p className="tabular-nums">dont versé {eur(p.paid, { round: true })}</p>
    </div>
  )
}

interface Props {
  capital: number
  inputs: FireInputs
  expenses: number
  onChange: (inputs: FireInputs) => void
  onExpenses: (expenses: number) => void
}

export function FireCard({ capital, inputs, expenses, onChange, onExpenses }: Props) {
  const { eur, hidden } = usePrivacy()
  const [draft, setDraft] = useState(String(expenses).replace('.', ','))
  const target = fireTarget(expenses)
  const months = target > 0 ? monthsToTarget(capital, inputs.monthly, inputs.rate, target) : null
  const reached = months === null ? null : new Date(new Date().getFullYear(), new Date().getMonth() + months, 1)
  const points = projectFire(capital, inputs)
  const end = points[points.length - 1]
  // Au-delà du capital projeté, la ligne écraserait les courbes
  const showTarget = target > 0 && target <= end.capital
  const stats = [
    { label: 'Total versé', value: end.paid, color: 'var(--color-etf)' },
    { label: 'Intérêts', value: end.capital - end.paid, color: 'var(--color-gain)' },
  ]

  return (
    <Card title="Simulateur FIRE">
      <p className="text-[15px] text-muted">Capital projeté dans {years(inputs.years)}</p>
      <p className="mt-1 text-[clamp(36px,11vw,48px)] leading-tight font-bold tracking-tight whitespace-nowrap tabular-nums">
        {eur(end.capital, { round: true })}
      </p>
      <p className="mt-1 text-[15px] text-muted">
        soit environ <span className="font-semibold text-ink tabular-nums">{eur((end.capital * 0.04) / 12, { round: true })}</span> par mois en retirant 4 % par an
      </p>

      <div className="mt-4 h-36" role="img" aria-label="Projection du capital et du total versé">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 6, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} hide />
            <YAxis hide domain={[0, 'dataMax']} />
            <Tooltip content={<FireTooltip />} cursor={{ stroke: 'var(--color-muted)', strokeWidth: 1 }} />
            <Area dataKey="capital" type="monotone" stroke="var(--color-gain)" strokeWidth={2} fill="var(--color-gain)" fillOpacity={0.14} isAnimationActive={false} />
            <Area dataKey="paid" type="monotone" stroke="var(--color-etf)" strokeWidth={2} fill="var(--color-etf)" fillOpacity={0.2} isAnimationActive={false} />
            {showTarget && (
              <ReferenceLine
                y={target}
                stroke="var(--color-muted)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                label={{ value: 'Montant FIRE', position: 'insideTopLeft', fill: 'var(--color-muted)', fontSize: 13 }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="flex items-center gap-2 text-[13px] text-muted">
              <span className="size-2.5 rounded-full" style={{ background: s.color }} />
              {s.label}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{eur(s.value, { round: true })}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6">
        <label htmlFor="fire-expenses" className="mb-1.5 block text-[15px] text-muted">
          Dépenses mensuelles cibles
        </label>
        <AmountInput
          id="fire-expenses"
          value={hidden ? '••••' : draft}
          disabled={hidden}
          invalid={parseAmount(draft) === null}
          onChange={(value) => {
            setDraft(value)
            onExpenses(Math.min(parseAmount(value) ?? 0, 1e6))
          }}
        />
        {target > 0 ? (
          <dl className="mt-3 grid grid-cols-2 gap-3 rounded-2xl bg-bg/60 p-4">
            <div>
              <dt className="text-[13px] text-muted">Montant FIRE (règle des 4 %)</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums">{eur(target, { round: true })}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted">Objectif atteint</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums">
                {months === 0 ? 'Déjà atteint' : reached ? `En ${reached.getFullYear()}` : 'Hors de portée'}
              </dd>
              <dd className="text-[13px] text-muted">
                {months === null ? 'même en 80 ans' : months > 0 && `dans ${months < 12 ? `${months} mois` : years(Math.round(months / 12))}`}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-[13px] text-muted">Indiquez vos dépenses pour calculer votre objectif.</p>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-2">
        <Slider id="fire-monthly" label="Apport mensuel" display={eur(inputs.monthly, { round: true })} value={inputs.monthly} min={0} max={3000} step={10} onChange={(monthly) => onChange({ ...inputs, monthly })} />
        <Slider id="fire-rate" label="Rendement annuel estimé" display={`${inputs.rate.toLocaleString('fr-FR')} %`} value={inputs.rate} min={0} max={12} step={0.5} onChange={(rate) => onChange({ ...inputs, rate })} />
        <Slider id="fire-years" label="Horizon" display={years(inputs.years)} value={inputs.years} min={1} max={40} onChange={(y) => onChange({ ...inputs, years: y })} />
      </div>
      <p className="mt-3 text-[13px] text-muted">
        Le total versé inclut votre patrimoine actuel. Hors inflation, frais et fiscalité ; rendement non garanti.
      </p>
    </Card>
  )
}
