import { useState, type FormEvent } from 'react'
import { usePrivacy } from '../../context/PrivacyContext'
import { parseAmount, toInput } from '../../lib/format'
import { newId } from '../../lib/journal'
import type { BudgetLine, BudgetTarget, Debt } from '../../types'
import { AmountInput } from '../ui/AmountInput'
import { Segmented } from '../ui/Segmented'

interface Props {
  type: BudgetTarget['type']
  /** Ligne à modifier ; absente pour une création */
  initial?: BudgetLine | Debt
  /** Renvoient false si l'enregistrement a échoué */
  onSave: (item: BudgetLine | Debt) => Promise<boolean>
  onDelete: () => Promise<boolean>
}

const TITLES = { incomes: 'Nouveau revenu', charges: 'Nouvelle charge', debts: 'Argent à rendre' }
const PLACEHOLDERS = { incomes: 'Salaire', charges: 'Loyer', debts: 'Prénom' }
const FAILED = 'Enregistrement impossible. Vos données précédentes sont intactes.'

export function BudgetForm({ type, initial, onSave, onDelete }: Props) {
  const { hidden } = usePrivacy()
  const line = type === 'debts' ? undefined : (initial as BudgetLine | undefined)
  const debt = type === 'debts' ? (initial as Debt | undefined) : undefined
  const [name, setName] = useState(initial?.name ?? '')
  const [draft, setDraft] = useState(initial?.amount ? toInput(initial.amount) : '')
  const [repaid, setRepaid] = useState(debt?.repaid ? toInput(debt.repaid) : '')
  const [kind, setKind] = useState<'bill' | 'saving'>(line?.saving ? 'saving' : 'bill')
  const [repeat, setRepeat] = useState<'monthly' | 'once'>(line?.once ? 'once' : 'monthly')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<boolean>) => {
    if (busy) return
    setError('')
    setBusy(true)
    if (!(await action())) {
      setBusy(false)
      setError(FAILED)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const label = name.trim()
    // Vide = 0 : une charge peut rester dans la liste sans montant ce mois-ci
    const amount = draft.trim() ? parseAmount(draft) : 0
    const back = repaid.trim() ? parseAmount(repaid) : 0
    if (!label) return setError('Donnez un nom à cette ligne.')
    if (amount === null || back === null || amount > 1e9 || back > 1e9) return setError('Ce montant n\'est pas valide.')
    const base = { id: initial?.id ?? newId(), name: label, amount }
    if (type === 'debts') {
      if (!amount) return setError('Indiquez le montant à rendre.')
      if (back > amount) return setError('Le montant rendu dépasse le total.')
      return void run(() => onSave({ ...base, repaid: back }))
    }
    void run(() =>
      onSave({
        ...base,
        ...(line?.paid && { paid: true }),
        ...(type === 'charges' && kind === 'saving' && { saving: true }),
        ...(repeat === 'once' && { once: true }),
      }),
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <h2 className="flex min-h-11 items-center pr-14 text-xl font-semibold tracking-tight">{initial?.name ?? TITLES[type]}</h2>
      <div>
        <label htmlFor="budget-name" className="mb-1.5 block text-[15px] font-medium">
          Nom
        </label>
        <input
          id="budget-name"
          value={name}
          maxLength={60}
          autoComplete="off"
          placeholder={PLACEHOLDERS[type]}
          onChange={(e) => setName(e.target.value)}
          className="h-14 w-full rounded-2xl bg-bg px-4 text-[17px] placeholder:text-muted/60"
        />
      </div>
      <div>
        <label htmlFor="budget-amount" className="mb-1.5 block text-[15px] font-medium">
          {type === 'debts' ? 'Montant total' : 'Montant'}
        </label>
        <AmountInput id="budget-amount" value={hidden ? '••••' : draft} disabled={hidden} onChange={setDraft} />
      </div>
      {type === 'debts' ? (
        <div>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <label htmlFor="budget-repaid" className="text-[15px] font-medium">
              Déjà rendu
            </label>
            {!hidden && (
              <button type="button" onClick={() => setRepaid(draft)} className="min-h-11 px-1 text-[15px] font-semibold text-tint">
                Tout rendu
              </button>
            )}
          </div>
          <AmountInput id="budget-repaid" value={hidden ? '••••' : repaid} disabled={hidden} onChange={setRepaid} />
        </div>
      ) : (
        <>
          {type === 'charges' && (
            <Segmented
              label="Nature"
              value={kind}
              onChange={setKind}
              options={[
                { id: 'bill', label: 'Dépense' },
                { id: 'saving', label: 'Épargne' },
              ]}
            />
          )}
          <div>
            <Segmented
              label="Fréquence"
              value={repeat}
              onChange={setRepeat}
              options={[
                { id: 'monthly', label: 'Chaque mois' },
                { id: 'once', label: 'Ce mois-ci' },
              ]}
            />
            <p className="mt-2 text-[13px] text-muted">
              {repeat === 'monthly' ? 'Le montant sera repris le mois prochain.' : 'Le montant repartira à zéro le mois prochain.'}
            </p>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-[15px] font-medium text-loss">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="min-h-14 rounded-2xl bg-primary text-[17px] font-semibold text-on-primary active:opacity-80 disabled:opacity-50">
        Enregistrer
      </button>
      {initial && (
        <button type="button" disabled={busy} onClick={() => void run(onDelete)} className="-mt-2 min-h-12 text-[15px] font-medium text-loss">
          Supprimer
        </button>
      )}
    </form>
  )
}
