import { Download, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { usePrivacy } from '../context/PrivacyContext'
import { useOnline } from '../hooks/usePortfolio'
import { formatStamp } from '../lib/format'
import { totalValue } from '../lib/portfolio'
import { exportBackup, exportData, readImportFile, type ImportedFile } from '../services/backupFile'
import { applyTheme } from '../services/appearance'
import { usePreference } from '../services/preferences'
import type { CloudService, CloudSession } from '../services/cloud'
import type { PortfolioState } from '../services/portfolioRepository'
import type { Budget, Portfolio } from '../types'
import { AccountSection } from './AccountSection'
import { Segmented } from './ui/Segmented'
import { storageLabel } from './StorageStatus'

interface Props {
  state: PortfolioState
  budget: Budget | null
  /** Absent quand Supabase n'est pas configuré */
  cloud?: { service: CloudService; session: CloudSession }
  onReadBackup: () => Promise<unknown>
  /** Renvoie false si l'enregistrement a échoué */
  onReplace: (next: ImportedFile) => Promise<boolean>
}

const isCancel = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'
const BUTTON = 'flex min-h-14 w-full items-center gap-3 rounded-2xl bg-raised px-4 text-left font-semibold active:opacity-80'

export function DataSheet({ state, budget, cloud, onReadBackup, onReplace }: Props) {
  const { eur } = usePrivacy()
  const online = useOnline()
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{ name: string; file: ImportedFile } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = state.portfolio
  const [theme, setTheme] = usePreference('theme')

  const attempt = async (action: () => Promise<void>, fallback: string) => {
    setError('')
    try {
      await action()
    } catch (e) {
      if (!isCancel(e)) setError(fallback)
    }
  }

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    try {
      setPreview({ name: file.name, file: await readImportFile(file) })
    } catch (err) {
      setPreview(null)
      setError(`Import refusé. ${err instanceof Error ? err.message : 'Fichier illisible.'}`)
    }
  }

  if (preview) {
    const { portfolio, budget: nextBudget } = preview.file
    const next = portfolio ?? current
    const names = (from: Portfolio, against: Portfolio) => {
      const ids = new Set(against.positions.map((p) => p.id))
      return from.positions.filter((p) => !ids.has(p.id)).map((p) => p.name)
    }
    const added = names(next, current)
    const removed = names(current, next)
    const months = (b?: Budget | null) => Object.keys(b?.months ?? {}).length
    const rows = [
      ...(portfolio
        ? [
            ['Patrimoine', eur(totalValue(current.positions)), eur(totalValue(next.positions))],
            ['Lignes', current.positions.length, next.positions.length],
            ['Opérations', current.operations.length, next.operations.length],
          ]
        : []),
      ...(nextBudget
        ? [
            ['Mois de budget', months(budget), months(nextBudget)],
            ['Sommes à rendre', budget?.debts.length ?? 0, nextBudget.debts.length],
          ]
        : []),
    ]
    return (
      <div>
        <h2 className="flex min-h-11 items-center pr-14 text-xl font-semibold tracking-tight">{portfolio ? 'Remplacer vos données ?' : 'Remplacer votre budget ?'}</h2>
        <p className="mt-1 text-[15px] break-words text-muted">{preview.name}</p>
        {!portfolio && <p className="mt-1 text-[15px] text-muted">Vos positions ne changent pas.</p>}
        <table className="mt-5 w-full text-[15px] tabular-nums">
          <thead className="text-[13px] text-muted">
            <tr>
              <td />
              <th className="pb-2 text-right font-medium">Actuel</th>
              <th className="pb-2 text-right font-medium">Fichier</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(([label, before, after]) => (
              <tr key={label}>
                <th className="py-3 text-left font-normal text-muted">{label}</th>
                <td className="py-3 text-right whitespace-nowrap">{before}</td>
                <td className="py-3 text-right font-semibold whitespace-nowrap">{after}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {added.length > 0 && <p className="mt-3 text-[15px]"><span className="text-muted">Ajoutées : </span>{added.join(', ')}</p>}
        {removed.length > 0 && <p className="mt-3 text-[15px]"><span className="text-muted">Retirées : </span>{removed.join(', ')}</p>}
        {error && <p role="alert" className="mt-4 text-[15px] font-medium text-loss">{error}</p>}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setPreview(null)} className="min-h-13 rounded-2xl bg-raised font-semibold active:opacity-80">
            Annuler
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              if (!(await onReplace(preview.file))) {
                setBusy(false)
                setError('Enregistrement impossible : vos données actuelles sont intactes.')
              }
            }}
            className="min-h-13 rounded-2xl bg-primary font-semibold text-on-primary active:opacity-80 disabled:opacity-50"
          >
            Remplacer
          </button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <h2 className="flex min-h-11 items-center pr-14 text-xl font-semibold tracking-tight">Réglages</h2>
      <div className="mt-3">
        <Segmented
          label="Apparence"
          value={theme}
          onChange={(next) => {
            setTheme(next)
            applyTheme(next)
          }}
          options={[
            { id: 'dark', label: 'Sombre' },
            { id: 'light', label: 'Clair' },
            { id: 'auto', label: 'Automatique' },
          ]}
        />
      </div>
      <dl className="mt-3 divide-y divide-line text-[15px]">
        {[
          ['Stockage', storageLabel(state.mode, true)],
          ['Réseau', online ? 'En ligne' : 'Hors ligne'],
          ...(state.pending ? [['En attente d\'envoi', `${state.pending} saisie${state.pending > 1 ? 's' : ''}`]] : []),
          [state.mode === 'remote' ? 'Dernière synchronisation' : 'Dernier enregistrement', state.savedAt ? formatStamp(state.savedAt) : 'Aucun'],
          ['Journal', `${current.operations.length} opérations`],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-3">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {state.warning && <p className="mt-3 text-[15px] text-loss">{state.warning}</p>}
      {cloud && <AccountSection {...cloud} />}
      <div className="mt-4 flex flex-col gap-3">
        <button type="button" className={BUTTON} onClick={() => attempt(() => exportData(current, budget), 'Export impossible sur cet appareil.')}>
          <Download size={20} aria-hidden /> Exporter en JSON
        </button>
        <button type="button" className={BUTTON} onClick={() => input.current?.click()}>
          <Upload size={20} aria-hidden /> Importer un fichier
        </button>
        {state.hasBackup && (
          <button type="button" className={BUTTON} onClick={() => attempt(async () => exportBackup(await onReadBackup()), 'Copie de secours illisible.')}>
            <Download size={20} aria-hidden /> Exporter la copie de secours
          </button>
        )}
        <input ref={input} id="import-file" type="file" accept=".json,application/json" className="hidden" aria-label="Fichier à importer" onChange={pick} />
      </div>
      {error && <p role="alert" className="mt-4 text-[15px] font-medium text-loss">{error}</p>}
      <p className="mt-4 text-[13px] text-muted">
        {state.mode === 'remote'
          ? 'Vos positions sont enregistrées sur votre compte, avec une copie sur cet appareil. Le budget reste sur cet appareil : exportez-le régulièrement.'
          : 'Vos données restent sur cet appareil et le navigateur peut les effacer : exportez-les régulièrement.'}{' '}
        Le fichier exporté contient vos montants en clair.
      </p>
    </div>
  )
}
