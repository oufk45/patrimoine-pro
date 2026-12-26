import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { PortfolioRepository, PortfolioState } from '../services/portfolioRepository'
import type { Portfolio, PortfolioChange } from '../types'

/** Seul pont entre React et le dépôt ; `state` vaut null pendant le chargement */
export function usePortfolio(repository: PortfolioRepository) {
  const [state, setState] = useState<PortfolioState | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setError('')
    const refresh = () =>
      repository.load().then(
        (next) => alive && setState(next),
        (e) => alive && setError(e instanceof Error ? e.message : 'Chargement impossible.'),
      )
    void refresh()
    const unsubscribe = repository.subscribe(refresh)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [repository, attempt])

  // L'écran ne change qu'après l'enregistrement réel ; un échec remonte à l'appelant
  const commit = useCallback(async (change: PortfolioChange) => setState(await repository.commit(change)), [repository])
  const replaceAll = useCallback(async (p: Portfolio) => setState(await repository.replaceAll(p)), [repository])
  return { state, error, retry: () => setAttempt((n) => n + 1), commit, replaceAll }
}

const watchNetwork = (notify: () => void) => {
  addEventListener('online', notify)
  addEventListener('offline', notify)
  return () => {
    removeEventListener('online', notify)
    removeEventListener('offline', notify)
  }
}
export const useOnline = () => useSyncExternalStore(watchNetwork, () => navigator.onLine)
