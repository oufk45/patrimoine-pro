import { useEffect, useMemo, useState } from 'react'
import App from './App'
import type { AssistantProvider } from './services/assistant'
import type { CloudService, CloudSession } from './services/cloud'
import type { PortfolioRepository } from './services/portfolioRepository'

interface Props {
  local: PortfolioRepository
  /** null : Supabase non configuré, l'application reste entièrement locale */
  cloud: Promise<CloudService> | null
  assistant: AssistantProvider
}

/** Choisit le dépôt : Supabase quand on est connecté, sinon l'appareil */
export function Root({ local, cloud, assistant }: Props) {
  const [service, setService] = useState<CloudService | null>(null)
  const [session, setSession] = useState<CloudSession | null>(null)

  useEffect(() => {
    let stop: (() => void) | undefined
    let alive = true
    cloud
      ?.then((s) => {
        if (!alive) return
        setService(s)
        stop = s.watch(setSession)
      })
      // Module Supabase non chargé : l'application locale reste utilisable
      .catch(() => alive && setSession({ user: null, recovering: false, expired: false }))
    return () => {
      alive = false
      stop?.()
    }
  }, [cloud])

  const userId = session?.user?.id
  const repository = useMemo(
    () => (service && session?.user ? service.repositoryFor(session.user) : local),
    // Même utilisateur, même dépôt : un simple rafraîchissement de session ne recharge rien
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [service, userId, local],
  )

  // Bref fond uni le temps de relire la session, pour ne pas montrer le mauvais portefeuille
  if (cloud && !session) return null
  return <App key={userId ?? 'local'} repository={repository} assistant={assistant} cloud={service && session ? { service, session } : undefined} />
}
