import { Cloud, CloudOff, CloudUpload, HardDrive, TriangleAlert, WifiOff } from 'lucide-react'
import { useOnline } from '../hooks/usePortfolio'
import { formatStamp } from '../lib/format'
import type { PortfolioState, StorageMode } from '../services/portfolioRepository'

export const storageLabel = (mode: StorageMode, long = false) =>
  ({
    local: long ? 'Local (cet appareil)' : 'Local',
    remote: 'Synchronisé',
    memory: long ? 'Mémoire, non enregistré' : 'Non enregistré',
  })[mode]

function useStatus(state: PortfolioState) {
  const online = useOnline()
  return {
    Icon: state.mode === 'memory' ? CloudOff : state.warning ? TriangleAlert : !online ? WifiOff : state.mode === 'local' ? HardDrive : state.pending ? CloudUpload : Cloud,
    alert: state.mode === 'memory' || !!state.warning,
    label: state.mode === 'memory' || online ? (state.pending ? 'En attente' : storageLabel(state.mode)) : 'Hors ligne',
  }
}

/** Sous le titre : où sont les données et quand elles ont été enregistrées */
export function StorageLine({ state }: { state: PortfolioState }) {
  const { alert, label } = useStatus(state)
  return (
    <p data-storage className={`text-[13px] tabular-nums ${alert ? 'text-loss' : 'text-muted'}`}>
      {label}
      {state.savedAt && ` · ${formatStamp(state.savedAt)}`}
    </p>
  )
}

export function StorageButton({ state, onOpen }: { state: PortfolioState; onOpen: () => void }) {
  const { Icon, alert, label } = useStatus(state)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Sauvegarde : ${label}${state.savedAt ? `, enregistré le ${formatStamp(state.savedAt)}` : ''}`}
      className={`grid size-11 place-items-center rounded-full bg-card ${alert ? 'text-loss' : 'text-ink'}`}
    >
      <Icon size={20} aria-hidden />
    </button>
  )
}
