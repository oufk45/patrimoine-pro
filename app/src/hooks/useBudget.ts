import { useCallback, useEffect, useState } from 'react'
import { budgetStore } from '../services/budgetStore'
import type { Budget } from '../types'

/** `budget` vaut null pendant le chargement ou si la lecture a échoué (`failed`) */
export function useBudget() {
  const [budget, setBudget] = useState<Budget | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    budgetStore.load().then(
      (next) => {
        setBudget(next)
        setFailed(false)
      },
      () => setFailed(true),
    )
  }, [])

  useEffect(() => {
    load()
    // Relit au retour sur l'app : un autre onglet a pu écrire
    const wake = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [load])

  const update = useCallback(async (change: (current: Budget) => Budget) => setBudget(await budgetStore.update(change)), [])
  return { budget, failed, retry: load, update }
}
