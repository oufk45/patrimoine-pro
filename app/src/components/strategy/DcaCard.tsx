import { useState } from 'react'
import { usePrivacy } from '../../context/PrivacyContext'
import type { DcaLine } from '../../lib/dca'
import { rebalance } from '../../lib/finance'
import { formatPct, parseAmount } from '../../lib/format'
import type { DcaMode, DcaPlan } from '../../types'
import { AmountInput } from '../ui/AmountInput'
import { Card } from '../ui/Card'
import { Segmented } from '../ui/Segmented'
import { Slider } from '../ui/Slider'

interface Props {
  plan: DcaPlan
  mode: DcaMode
  lines: DcaLine[]
  onPlan: (plan: DcaPlan) => void
  onMode: (mode: DcaMode) => void
  onSave: () => void
}

export function DcaCard({ plan, mode, lines, onPlan, onMode, onSave }: Props) {
  const { eur, hidden } = usePrivacy()
  const [draft, setDraft] = useState(String(plan.amount).replace('.', ','))
  const invalid = parseAmount(draft) === null

  return (
    <Card title="Conseiller DCA">
      <label htmlFor="dca-amount" className="mb-1.5 block text-[15px] text-muted">
        À investir ce mois-ci
      </label>
      <AmountInput
        id="dca-amount"
        value={hidden ? '••••' : draft}
        disabled={hidden}
        invalid={invalid}
        onChange={(value) => {
          setDraft(value)
          onPlan({ ...plan, amount: parseAmount(value) ?? 0 })
        }}
      />
      {invalid && <p className="mt-2 text-[13px] text-loss">Saisissez un montant, par exemple 360.</p>}

      <div className="mt-4">
        <Segmented
          label="Mode de répartition"
          value={mode}
          onChange={onMode}
          options={[
            { id: 'standard', label: 'Standard' },
            { id: 'soft', label: 'Rééquilibrage doux' },
          ]}
        />
      </div>
      <p className="mt-2 text-[13px] text-muted">
        {mode === 'standard'
          ? 'Le versement suit exactement vos cibles.'
          : '70 % suivent vos cibles, 30 % vont aux ETF en retard. Rien n\'est vendu.'}
      </p>

      {lines.length ? (
        <div className="mt-5 flex flex-col gap-3">
          {lines.map((l) => (
            <div key={l.id}>
              <Slider
                id={`dca-${l.id}`}
                label={l.name}
                display={eur(l.amount)}
                value={plan.weights[l.id]}
                min={0}
                max={100}
                color="var(--color-etf)"
                onChange={(value) => onPlan({ ...plan, weights: rebalance(plan.weights, l.id, value) })}
              />
              <p className="-mt-1.5 flex flex-wrap justify-between gap-x-3 text-[13px] text-muted tabular-nums">
                <span>
                  Cible <span className="font-semibold text-ink">{plan.weights[l.id]} %</span> · actuel {formatPct(l.current)}
                </span>
                {mode === 'soft' && l.shift !== 0 && <span>{eur(l.shift, { signed: true })} vs standard</span>}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-5 text-[15px] text-muted">Ajoutez un ETF sur votre PEA pour répartir ce versement.</p>
      )}
      <button
        type="button"
        onClick={onSave}
        disabled={plan.amount <= 0 || !lines.length}
        className="mt-5 min-h-13 w-full rounded-2xl bg-primary font-semibold text-on-primary active:opacity-80 disabled:opacity-40"
      >
        Enregistrer ce plan
      </button>
    </Card>
  )
}
