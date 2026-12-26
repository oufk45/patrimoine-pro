import { createClient, type AuthError, type Session } from '@supabase/supabase-js'
import type { CloudService, CloudSession, CloudUser } from './cloud'
import { kv } from './kvStore'
import type { PortfolioRepository } from './portfolioRepository'
import { cacheKey, SupabaseRepository } from './supabaseRepository'

/** Adresse de l'app, sous-dossier compris (GitHub Pages) */
const appUrl = () => location.origin + location.pathname

const SESSION_KEY = 'session'

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou mot de passe incorrect.',
  email_not_confirmed: 'Ouvrez d\'abord le lien de confirmation reçu par e-mail.',
  user_already_exists: 'Un compte existe déjà avec cet e-mail.',
  weak_password: 'Mot de passe trop simple.',
  same_password: 'Choisissez un mot de passe différent de l\'ancien.',
  signup_disabled: 'La création de compte est désactivée sur ce projet.',
  over_email_send_rate_limit: 'Trop d\'e-mails envoyés. Réessayez dans une heure.',
  over_request_rate_limit: 'Trop d\'essais. Réessayez dans quelques minutes.',
  email_address_invalid: 'Adresse e-mail refusée.',
}
function check(error: AuthError | null) {
  if (!error) return
  if (error.name === 'AuthRetryableFetchError') throw new Error('Serveur injoignable. Vérifiez votre connexion.')
  throw new Error(MESSAGES[error.code ?? ''] ?? `Opération refusée par le serveur (${error.code ?? error.status ?? 'inconnu'}).`)
}

const toUser = (user: Session['user'] | undefined): CloudUser | null => (user ? { id: user.id, email: user.email ?? '' } : null)

export function createSupabaseCloud(url: string, anonKey: string, local: PortfolioRepository): CloudService {
  const client = createClient(url, anonKey, {
    auth: {
      storageKey: SESSION_KEY,
      // Session dans IndexedDB : LocalStorage reste réservé aux préférences
      storage: {
        getItem: async (key) => (await kv.get<string>(key)) ?? null,
        setItem: async (key, value) => void (await kv.update<string>(key, () => value)),
        removeItem: (key) => kv.remove(key),
      },
    },
  })
  /** Jeton expiré hors ligne : supabase-js annonce « pas de session » alors qu'elle est toujours enregistrée */
  const storedUser = async () => {
    try {
      return toUser((JSON.parse((await kv.get<string>(SESSION_KEY)) ?? 'null') as Session | null)?.user)
    } catch {
      return null
    }
  }
  const repositories = new Map<string, SupabaseRepository>()
  let current: CloudUser | null = null
  let leaving = false

  return {
    watch(onChange) {
      const emit = (session: CloudSession) => {
        current = session.user
        if (alive) onChange(session)
      }
      let alive = true
      let expired = false
      // Écran immédiat : hors ligne, supabase-js passe jusqu'à 30 s à renouveler un jeton expiré avant de répondre
      let answered = false
      void storedUser().then((stored) => {
        if (stored && !answered) emit({ user: stored, recovering: false, expired: false })
      })
      const { data } = client.auth.onAuthStateChange((event, session) => {
        const user = toUser(session?.user)
        answered = true
        if (event === 'INITIAL_SESSION' && !user)
          return void storedUser().then((stored) => emit({ user: stored, recovering: false, expired: !stored && expired }))
        if (event === 'PASSWORD_RECOVERY') return emit({ user, recovering: true, expired: false })
        if (event === 'USER_UPDATED') return emit({ user, recovering: false, expired: false })
        if (event === 'SIGNED_OUT') {
          expired = !leaving
          return emit({ user: null, recovering: false, expired })
        }
        // SIGNED_IN revient à chaque retour au premier plan, TOKEN_REFRESHED chaque heure
        if (user && user.id !== current?.id) emit({ user, recovering: false, expired: false })
      })
      return () => {
        alive = false
        data.subscription.unsubscribe()
      }
    },
    async signIn(email, password) {
      check((await client.auth.signInWithPassword({ email, password })).error)
    },
    async signUp(email, password) {
      const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } })
      check(error)
      return data.session ? 'ready' : 'confirm'
    },
    async signOut() {
      const user = current
      const repository = user && repositories.get(user.id)
      if (repository) {
        await repository.sync()
        if (await repository.pending())
          throw new Error('Des saisies attendent d\'être envoyées. Reconnectez-vous à Internet avant de vous déconnecter.')
      }
      leaving = true
      try {
        check((await client.auth.signOut({ scope: 'local' })).error)
        // Rien ne doit rester lisible sur un appareil déconnecté
        if (user) await Promise.all([kv.remove(cacheKey(user.id)), kv.remove(`backup:${user.id}`)])
      } finally {
        leaving = false
      }
    },
    async sendPasswordReset(email) {
      check((await client.auth.resetPasswordForEmail(email, { redirectTo: appUrl() })).error)
    },
    async changePassword(password) {
      check((await client.auth.updateUser({ password })).error)
    },
    repositoryFor(user) {
      let repository = repositories.get(user.id)
      if (!repository) {
        repository = new SupabaseRepository(client, user.id, async () => (await local.load()).portfolio)
        repositories.set(user.id, repository)
      }
      return repository
    },
  }
}
