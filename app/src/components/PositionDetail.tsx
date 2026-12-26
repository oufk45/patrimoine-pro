import { useState } from 'react'
import { usePrivacy } from '../context/PrivacyContext'
import { CLASS_META, ENVELOPE_LABEL } from '../data/positions'
import { EXPOSURES } from '../data/exposure'
import { formatDay, formatPct, formatSignedPct } from '../lib/format'
import { positionPerf } from '../lib/portfolio'
import type { Operation, Position } from '../types'
import { Badge } from './ui/Badge'
import { Perf } from './ui/Perf'

interface Props {
  position: Position
  total: number
  /** Journal de cette ligne, du plus récent au plus ancien */
  operations: Operation[]
  onUpdate: () => void
  onContribute: () => void
  onDelete: (purgeHistory: boolean) => void
}

export function PositionDetail({ position: p, total, operations, onUpdate, onContribute, onDelete }: Props) {
  const { eur } = usePrivacy()
  const [confirming, setConfirming] = useState(false)
  const [purge, setPurge] = useState(false)
  const perf = positionPerf(p)

  const rows: [string, string][] = [
    ['Poids dans le patrimoine', formatPct(total > 0 ? p.value / total : 0)],
    ['Enveloppe', ENVELOPE_LABEL[p.envelope]],
    ['Classe d\'actifs', CLASS_META[p.assetClass].label],
  ]
  if (perf !== null) rows.unshift(['Montant investi', eur(p.cost)])
  if (p.exposure) rows.push(['Zone', EXPOSURES[p.exposure].label])

  if (confirming)
    return (
      <div>
        <h2 className="flex min-h-11 items-center pr-14 text-xl font-semibold tracking-tight">Supprimer {p.name} ?</h2>
        <p className="mt-2 text-[15px] text-muted">
          La ligne ({eur(p.value)}) quitte votre patrimoine. Sa valeur passée reste visible sur la courbe.
        </p>
        <label className="mt-5 flex min-h-14 items-center gap-3 rounded-2xl bg-bg px-4 py-3 text-[15px]">
          <input id="purge-history" type="checkbox" checked={purge} onChange={(e) => setPurge(e.target.checked)} className="size-5 shrink-0 accent-ink" />
          Saisie par erreur : effacer aussi son historique
        </label>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setConfirming(false)} className="min-h-13 rounded-2xl bg-raised font-semibold active:opacity-80">
            Annuler
          </button>
          <button type="button" onClick={() => onDelete(purge)} className="min-h-13 rounded-2xl bg-loss font-semibold text-on-primary active:opacity-80">
            Supprimer
          </button>
        </div>
      </div>
    )

  return (
    <div>
      <div className="flex min-h-11 items-center gap-3 pr-14">
        <Badge position={p} />
        <h2 className="text-lg font-semibold tracking-tight">{p.name}</h2>
      </div>
      <p className="mt-5 text-4xl font-bold tracking-tight tabular-nums">{eur(p.value)}</p>
      {perf !== null && (
        <p className="mt-1.5 text-[15px] font-semibold">
          <Perf value={perf}>
            {eur(p.value - p.cost, { signed: true })} ({formatSignedPct(perf)})
          </Perf>
        </p>
      )}
      <dl className="mt-5 divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-3 text-[15px]">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-4 text-[15px] font-semibold">Dernières opérations</h3>
      <ul className="mt-1">
        {operations.slice(0, 4).map((op) => (
          <li key={op.id} className="flex justify-between gap-4 py-1.5 text-[13px] text-muted">
            <span className="min-w-0 break-words">
              {formatDay(Date.parse(op.date))} · {op.note ?? (op.type === 'deposit' ? 'Apport' : 'Valorisation')}
            </span>
            <span className="shrink-0 tabular-nums">{eur(op.amountEur, { signed: op.type === 'deposit' })}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={onContribute} className="min-h-13 rounded-2xl bg-raised font-semibold active:opacity-80">
          Ajouter un apport
        </button>
        <button type="button" onClick={onUpdate} className="min-h-13 rounded-2xl bg-primary font-semibold text-on-primary active:opacity-80">
          Mettre à jour
        </button>
      </div>
      <button type="button" onClick={() => setConfirming(true)} className="mt-2 min-h-12 w-full text-[15px] font-medium text-loss">
        Supprimer la ligne
      </button>
    </div>
  )
}
