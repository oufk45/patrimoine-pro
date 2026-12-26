import { ChevronDown } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { usePrivacy } from '../context/PrivacyContext'
import { CATALOG, ENVELOPE_LABEL } from '../data/positions'
import { EXPOSURES } from '../data/exposure'
import { parseAmount, toInput } from '../lib/format'
import type { EditMode, Envelope, ExposureId, Position } from '../types'
import { AmountInput } from './ui/AmountInput'
import { Segmented } from './ui/Segmented'

export type Edit =
  | { mode: 'update'; id: string; value: number; cost: number; note: string }
  | { mode: 'contribution'; id: string; amount: number; note: string }
  | { mode: 'create'; position: Omit<Position, 'id'>; note: string }

interface Props {
  positions: Position[]
  initialMode: EditMode
  initialTarget?: string
  /** Renvoie false si l'enregistrement a échoué */
  onSubmit: (edit: Edit) => Promise<boolean>
}

const FIELD = 'h-14 w-full rounded-2xl bg-bg px-4 text-[17px] text-ink placeholder:text-muted/70'

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[13px] text-muted">{hint}</p>}
    </div>
  )
}

function Select({ id, value, onChange, children }: { id: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <div className="relative">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} appearance-none pr-11`}>
        {children}
      </select>
      <ChevronDown size={20} aria-hidden className="pointer-events-none absolute top-4 right-4 text-muted" />
    </div>
  )
}

export function EditForm({ positions, initialMode, initialTarget, onSubmit }: Props) {
  const { hidden } = usePrivacy()
  // En mode confidentialité, les champs ne révèlent pas les montants actuels
  const prefill = (n = 0) => (hidden ? '' : toInput(n))
  const first = positions.find((p) => p.id === initialTarget) ?? positions[0]
  const template = initialMode === 'create' ? CATALOG.find((c) => c.id === initialTarget) : undefined

  const [mode, setMode] = useState<EditMode>(first ? initialMode : 'create')
  const [targetId, setTargetId] = useState(first?.id ?? '')
  const [value, setValue] = useState(() => (initialMode === 'create' || !first ? '' : prefill(first.value)))
  const [cost, setCost] = useState(() => (initialMode === 'create' || !first ? '' : prefill(first.cost)))
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [name, setName] = useState(template?.name ?? '')
  const [envelope, setEnvelope] = useState<Envelope>(template?.envelope ?? 'PEA')
  const [kind, setKind] = useState<'ETF' | 'STOCK'>(template ? 'STOCK' : 'ETF')
  const [zone, setZone] = useState<ExposureId>('US')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const current = positions.find((p) => p.id === targetId)
  const isCash = mode === 'create' ? envelope === 'CASH' : current?.assetClass === 'CASH'
  const listed = envelope === 'PEA' || envelope === 'CTO'

  const fill = (nextMode: EditMode, p = current) => {
    setValue(nextMode === 'create' || !p ? '' : prefill(p.value))
    setCost(nextMode === 'create' || !p ? '' : prefill(p.cost))
    setError('')
  }

  /** Lit le formulaire ; une chaîne est un message d'erreur */
  const read = (): Edit | string => {
    if (mode === 'contribution') {
      const sum = parseAmount(amount)
      return sum && current ? { mode, id: current.id, amount: sum, note } : 'Saisissez un apport supérieur à zéro, par exemple 100.'
    }
    const nextValue = parseAmount(value)
    if (nextValue === null) return 'Saisissez une valeur valide, par exemple 1 250,50.'
    if (mode === 'update') {
      if (!current) return 'Choisissez une position.'
      // Montant investi laissé vide : on garde l'actuel
      const nextCost = isCash ? nextValue : cost.trim() ? parseAmount(cost) : current.cost
      return nextCost === null ? 'Saisissez un montant investi valide.' : { mode, id: current.id, value: nextValue, cost: nextCost, note }
    }
    const label = name.trim()
    const nextCost = isCash ? nextValue : parseAmount(cost)
    if (!label) return 'Donnez un nom à la ligne.'
    if (nextCost === null) return 'Saisissez le montant investi, par exemple 1 000.'
    if (positions.some((p) => p.envelope === envelope && p.name.toLowerCase() === label.toLowerCase()))
      return `${label} existe déjà dans cette enveloppe : mettez-la à jour.`
    const known = CATALOG.find((c) => c.name.toLowerCase() === label.toLowerCase())
    return {
      mode,
      note,
      position: {
        name: label,
        tag: isCash ? '€' : (known?.tag ?? label.slice(0, 3).toUpperCase()),
        envelope,
        assetClass: listed ? kind : envelope === 'CASH' ? 'CASH' : 'CRYPTO',
        value: nextValue,
        cost: nextCost,
        ...(listed ? { exposure: zone } : {}),
      },
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const edit = read()
    if (typeof edit === 'string') return setError(edit)
    setError('')
    setBusy(true)
    if (!(await onSubmit(edit))) {
      setBusy(false)
      setError('Enregistrement impossible. Vos données précédentes sont intactes.')
    }
  }

  const options = (['PEA', 'CTO', 'CRYPTO', 'CASH'] as const).map((envelope) => {
    const group = positions.filter((p) => p.envelope === envelope)
    return group.length ? (
      <optgroup key={envelope} label={ENVELOPE_LABEL[envelope]}>
        {group.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </optgroup>
    ) : null
  })

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <h2 className="flex min-h-11 items-center pr-14 text-xl font-semibold tracking-tight">Ajout rapide</h2>
      {positions.length > 0 && (
        <Segmented
          label="Type d'opération"
          value={mode}
          onChange={(m) => {
            setMode(m)
            fill(m)
          }}
          options={[
            { id: 'update', label: 'Mise à jour' },
            { id: 'contribution', label: 'Apport' },
            { id: 'create', label: 'Nouvelle ligne' },
          ]}
        />
      )}

      {mode !== 'create' && (
        <Field id="edit-position" label={mode === 'update' ? 'Position' : 'Destination'}>
          <Select
            id="edit-position"
            value={targetId}
            onChange={(id) => {
              setTargetId(id)
              fill(mode, positions.find((p) => p.id === id))
            }}
          >
            {options}
          </Select>
        </Field>
      )}

      {mode === 'create' && (
        <>
          <Field id="new-envelope" label="Enveloppe">
            <Select id="new-envelope" value={envelope} onChange={(v) => setEnvelope(v as Envelope)}>
              {Object.entries(ENVELOPE_LABEL).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="new-name" label="Nom">
            <input id="new-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" placeholder={listed ? 'Ex. Nvidia' : isCash ? 'Ex. Livret A' : 'Ex. Bitcoin'} className={FIELD} />
          </Field>
          {listed && (
            <>
              <Segmented
                label="Classe d'actifs"
                value={kind}
                onChange={setKind}
                options={[
                  { id: 'ETF', label: 'ETF' },
                  { id: 'STOCK', label: 'Action' },
                ]}
              />
              <Field id="new-zone" label="Zone géographique">
                <Select id="new-zone" value={zone} onChange={(z) => setZone(z as ExposureId)}>
                  {Object.entries(EXPOSURES).map(([id, { label }]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
          )}
        </>
      )}

      {mode === 'contribution' ? (
        <Field id="edit-amount" label="Montant de l'apport">
          <AmountInput id="edit-amount" value={amount} placeholder="0,00" onChange={setAmount} />
        </Field>
      ) : (
        <>
          <Field id="edit-value" label={isCash ? 'Solde actuel' : 'Valeur actuelle'}>
            <AmountInput id="edit-value" value={value} placeholder={hidden && mode === 'update' ? '••••' : '0,00'} onChange={setValue} />
          </Field>
          {!isCash && (
            <Field
              id="edit-cost"
              label="Montant total investi"
              hint={mode === 'update' ? 'Quantité × PRU. Pour un nouvel achat, passez plutôt par « Apport ».' : 'Quantité × PRU.'}
            >
              <AmountInput id="edit-cost" value={cost} placeholder={hidden && mode === 'update' ? '•••• (inchangé)' : '0,00'} onChange={setCost} />
            </Field>
          )}
        </>
      )}

      <Field id="edit-note" label="Note (facultatif)">
        <input id="edit-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} autoComplete="off" className={FIELD} />
      </Field>

      {error && (
        <p role="alert" className="text-[15px] font-medium text-loss">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="disabled:opacity-50 min-h-14 rounded-2xl bg-primary text-[17px] font-semibold text-on-primary active:opacity-80">
        {mode === 'update' ? 'Enregistrer' : mode === 'create' ? 'Créer la ligne' : 'Ajouter l\'apport'}
      </button>
    </form>
  )
}
