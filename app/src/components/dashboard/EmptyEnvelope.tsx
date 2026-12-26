import { Plus } from 'lucide-react'
import { CATALOG } from '../../data/positions'
import type { EnvelopeFilter } from '../../types'

interface Props {
  filter: EnvelopeFilter
  onAdd: (targetId?: string) => void
  /** Présent quand tout le portefeuille est vide */
  onImport?: () => void
}

export function EmptyEnvelope({ filter, onAdd, onImport }: Props) {
  return (
    <section className="surface p-5">
      <h2 className="text-lg font-semibold tracking-tight">Aucune ligne ici</h2>
      <p className="mt-1.5 text-[15px] text-muted">Créez une première ligne : elle rejoint aussitôt votre patrimoine.</p>
      {onImport && (
        <button type="button" onClick={onImport} className="mt-5 min-h-13 w-full rounded-2xl bg-primary font-semibold text-on-primary active:opacity-80">
          Importer mes lignes
        </button>
      )}
      {filter !== 'CTO_CRYPTO' && (
        <button
          type="button"
          onClick={() => onAdd()}
          className={`min-h-13 w-full rounded-2xl font-semibold active:opacity-80 ${onImport ? 'mt-3 bg-raised' : 'mt-5 bg-primary text-on-primary'}`}
        >
          Créer une ligne
        </button>
      )}
      {filter === 'CTO_CRYPTO' && (
        <ul className="mt-5 grid grid-cols-2 gap-3">
          {CATALOG.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => onAdd(o.id)}
                className="flex min-h-24 w-full flex-col justify-between rounded-2xl bg-raised p-3.5 text-left active:opacity-80"
              >
                <span className="flex w-full items-center justify-between text-[13px] text-muted">
                  {o.tag}
                  <Plus size={18} aria-hidden />
                </span>
                <span className="font-semibold">{o.name || 'Ligne CTO'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
