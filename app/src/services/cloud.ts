import type { PortfolioRepository } from './portfolioRepository'

export interface CloudUser {
  id: string
  email: string
}

export interface CloudSession {
  user: CloudUser | null
  /** L'utilisateur arrive d'un lien « mot de passe oublié » */
  recovering: boolean
  /** Session fermée par le serveur, sans que l'utilisateur l'ait demandé */
  expired: boolean
}

/** Compte et synchronisation. L'UI ne connaît que ce contrat ; les méthodes rejettent avec un message lisible */
export interface CloudService {
  watch(onChange: (session: CloudSession) => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** `confirm` : un e-mail de confirmation doit d'abord être ouvert */
  signUp(email: string, password: string): Promise<'ready' | 'confirm'>
  signOut(): Promise<void>
  sendPasswordReset(email: string): Promise<void>
  changePassword(password: string): Promise<void>
  repositoryFor(user: CloudUser): PortfolioRepository
}
