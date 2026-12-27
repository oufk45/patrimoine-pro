import { ChartNoAxesCombined, House, Plus, ReceiptText, Sparkles, type LucideIcon } from 'lucide-react'
import type { TabId } from '../types'

const TABS: { id: TabId; label: string; Icon: LucideIcon }[] = [
  { id: 'home', label: 'Accueil', Icon: House },
  { id: 'budget', label: 'Budget', Icon: ReceiptText },
  { id: 'strategy', label: 'Stratégie', Icon: ChartNoAxesCombined },
  { id: 'assistant', label: 'Assistant', Icon: Sparkles },
]

interface Props {
  active: TabId
  onChange: (tab: TabId) => void
  /** Nom lu par VoiceOver : le « + » dépend de l'onglet */
  addLabel: string
  onAdd: () => void
}

/** Cinq colonnes égales dans un même conteneur : le « + » est centré sur le même axe que les onglets */
export function TabBar({ active, onChange, addLabel, onAdd }: Props) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <div className="glass dock pointer-events-auto mx-auto flex h-16 max-w-[448px] items-center rounded-full px-1.5">
        <nav aria-label="Navigation principale" className="flex h-13 flex-4">
          {TABS.map(({ id, label, Icon }) => {
            const current = id === active
            return (
              <button
                key={id}
                type="button"
                aria-current={current ? 'page' : undefined}
                onClick={() => onChange(id)}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-xs font-medium ${
                  current ? 'bg-(--dock-active) text-tint' : 'text-muted active:text-ink'
                }`}
              >
                <Icon size={23} aria-hidden />
                {label}
              </button>
            )
          })}
        </nav>
        <div className="grid h-13 flex-1 place-items-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label={addLabel}
            className="grid size-12 place-items-center rounded-full bg-primary text-on-primary transition-transform active:scale-92"
          >
            <Plus size={24} />
          </button>
        </div>
      </div>
    </div>
  )
}
