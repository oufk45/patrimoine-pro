import { useState, type FormEvent } from 'react'
import { usePrivacy } from '../context/PrivacyContext'
import type { DcaLine } from '../lib/dca'
import { parseAmount, toInput } from '../lib/format'
import { AmountInput } from './ui/AmountInput'

interface Props {
  lines: DcaLine[]
  /** Renvoie false si l'enregistrement a échoué */
  onSubmit: (amounts: { id: string; amount: number }[]) => Promise<boolean>
}

/** Opérations du plan, pré-remplies et ajustables au prix réellement payé */
export function PlanForm({ lines, onSubmit }: Props) {
  const { eur, hidden } = usePrivacy()
  const [drafts, setDrafts] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.id, toInput(l.amount)])))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const parsed = lines.map((l) => ({ id: l.id, amount: drafts[l.id].trim() ? parseAmount(drafts[l.id]) : 0 }))
  const total = parsed.reduce((sum, p) => sum + (p.amount ?? 0), 0)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (parsed.some((p) => p.amount === null)) return setError('Un des montants n\'est pas valide.')
    const amounts = parsed.flatMap((p) => (p.amount ? [{ id: p.id, amount: p.amount }] : []))
    if (!amounts.length) return setError('Saisissez au moins un montant.')
    setError('')
    setBusy(true)
    if (!(await onSubmit(amounts))) {
      setBusy(false)
      setError('Enregistrement impossible. Vos données précédentes sont intactes.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div>
        <h2 className="flex min-h-11 items-center pr-14 text-xl font-semibold tracking-tight">Versement du mois</h2>
        <p className="text-[15px] text-muted">Ajustez au montant réellement investi. Laissez vide pour ignorer une ligne.</p>
      </div>
      {lines.map((l) => (
        <div key={l.id}>
          <label htmlFor={`plan-${l.id}`} className="mb-1.5 block text-[15px] font-medium">
            {l.name}
          </label>
          <AmountInput
            id={`plan-${l.id}`}
            value={hidden ? '••••' : drafts[l.id]}
            disabled={hidden}
            onChange={(value) => setDrafts((d) => ({ ...d, [l.id]: value }))}
          />
        </div>
      ))}
      <p className="flex justify-between text-[17px] font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{eur(total)}</span>
      </p>
      {error && (
        <p role="alert" className="text-[15px] font-medium text-loss">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="min-h-14 rounded-2xl bg-primary text-[17px] font-semibold text-on-primary active:opacity-80 disabled:opacity-50">
        Enregistrer les opérations
      </button>
    </form>
  )
}
