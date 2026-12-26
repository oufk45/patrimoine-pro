import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { formatEur, MASK } from '../lib/format'
import { usePreference } from '../services/preferences'

interface Privacy {
  hidden: boolean
  toggle: () => void
  /** Formate un montant, ou le masque en mode confidentialité */
  eur: (n: number, options?: { round?: boolean; signed?: boolean }) => string
}

const PrivacyContext = createContext<Privacy | null>(null)

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = usePreference('hidden')
  const toggle = useCallback(() => setHidden(!hidden), [hidden, setHidden])
  const value = useMemo<Privacy>(
    () => ({
      hidden,
      toggle,
      eur: (n, { round, signed } = {}) =>
        hidden ? MASK : (signed && n > 0 ? '+' : '') + formatEur(n, round),
    }),
    [hidden, toggle],
  )
  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>
}

export function usePrivacy() {
  const context = useContext(PrivacyContext)
  if (!context) throw new Error('usePrivacy doit être utilisé dans <PrivacyProvider>')
  return context
}
