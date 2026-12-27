import { Eye, EyeOff } from 'lucide-react'
import { usePrivacy } from '../context/PrivacyContext'
import type { PortfolioState } from '../services/portfolioRepository'
import type { TabId } from '../types'
import { StorageButton, StorageLine } from './StorageStatus'

/** Titre à gauche, deux icônes à droite : l'état d'enregistrement passe sous le titre et ne peut plus le pousser */
export function Header({ tab, state, onOpenData }: { tab: TabId; state: PortfolioState | null; onOpenData: () => void }) {
  const { hidden, toggle } = usePrivacy()
  const hour = new Date().getHours()
  const titles: Record<TabId, string> = {
    home: hour >= 18 || hour < 5 ? 'Bonsoir' : 'Bonjour',
    budget: 'Budget',
    strategy: 'Stratégie',
    assistant: 'Assistant',
  }
  return (
    <header className="flex items-start justify-between gap-3 px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-3">
      <div className="min-w-0">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight">{titles[tab]}</h1>
        {state && <StorageLine state={state} />}
      </div>
      <div className="flex shrink-0 gap-2">
        {state && <StorageButton state={state} onOpen={onOpenData} />}
        <button
          type="button"
          onClick={toggle}
          aria-pressed={hidden}
          aria-label="Masquer les montants"
          className={`grid size-11 place-items-center rounded-full ${hidden ? 'bg-primary text-on-primary' : 'bg-card text-ink'}`}
        >
          {hidden ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </header>
  )
}
