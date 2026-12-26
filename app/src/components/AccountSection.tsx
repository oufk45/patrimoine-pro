import { useState, type FormEvent } from 'react'
import type { CloudService, CloudSession } from '../services/cloud'

const INPUT = 'h-14 w-full rounded-2xl bg-bg px-4 text-[17px] text-ink placeholder:text-muted/70'
const PRIMARY = 'min-h-13 w-full rounded-2xl bg-primary font-semibold text-on-primary active:opacity-80 disabled:opacity-50'
const LINK = 'min-h-11 text-[15px] font-medium text-muted underline underline-offset-4 active:text-ink'

type Mode = 'signin' | 'signup' | 'reset'
const SUBMIT: Record<Mode, string> = { signin: 'Se connecter', signup: 'Créer mon compte', reset: 'Recevoir le lien' }

/** Compte Supabase : connexion, création, mot de passe oublié, déconnexion */
export function AccountSection({ service, session }: { service: CloudService; session: CloudSession }) {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<string | void>) => {
    if (busy) return
    setBusy(true)
    setMessage(null)
    try {
      const text = await action()
      if (text) setMessage({ text, error: false })
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Une erreur est survenue.', error: true })
    } finally {
      setBusy(false)
    }
  }

  const creating = mode === 'signup' || session.recovering
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const address = email.trim()
    void run(async () => {
      if (!session.recovering && !/^\S+@\S+\.\S+$/.test(address)) throw new Error('Saisissez une adresse e-mail valide.')
      if (creating && password.length < 10) throw new Error('Choisissez au moins 10 caractères.')
      if (session.recovering) {
        await service.changePassword(password)
        setPassword('')
        return 'Mot de passe modifié.'
      }
      if (mode === 'reset') {
        await service.sendPasswordReset(address)
        return 'Si un compte existe, un lien vient d\'être envoyé.'
      }
      if (mode === 'signin') return service.signIn(address, password)
      if ((await service.signUp(address, password)) === 'confirm') {
        setMode('signin')
        return 'Ouvrez le lien reçu par e-mail, puis connectez-vous ici.'
      }
    })
  }

  const feedback = message && (
    <p role={message.error ? 'alert' : 'status'} className={`text-[15px] font-medium ${message.error ? 'text-loss' : 'text-ink'}`}>
      {message.text}
    </p>
  )

  if (session.user && !session.recovering)
    return (
      <section className="mt-5 flex flex-col gap-3 rounded-2xl bg-bg/60 p-4">
        <p className="text-[15px]">
          <span className="text-muted">Connecté : </span>
          <span className="font-medium break-all">{session.user.email}</span>
        </p>
        {feedback}
        <button type="button" disabled={busy} onClick={() => run(() => service.signOut())} className="min-h-12 rounded-2xl bg-raised font-semibold active:opacity-80 disabled:opacity-50">
          Se déconnecter
        </button>
      </section>
    )

  return (
    <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-3 rounded-2xl bg-raised/50 p-4">
      <h3 className="text-[17px] font-semibold">{session.recovering ? 'Nouveau mot de passe' : 'Synchroniser mes appareils'}</h3>
      {session.expired && !message && <p className="text-[15px] text-loss">Session expirée. Reconnectez-vous pour retrouver vos données.</p>}
      {!session.recovering && (
        <input id="account-email" aria-label="E-mail" type="email" autoComplete="username" autoCapitalize="none" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
      )}
      {(mode !== 'reset' || session.recovering) && (
        <input
          id="account-password"
          aria-label="Mot de passe"
          type="password"
          autoComplete={creating ? 'new-password' : 'current-password'}
          placeholder={creating ? 'Mot de passe (10 caractères min.)' : 'Mot de passe'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={INPUT}
        />
      )}
      {feedback}
      <button type="submit" disabled={busy} className={PRIMARY}>
        {session.recovering ? 'Enregistrer' : SUBMIT[mode]}
      </button>
      {!session.recovering && (
        <div className="flex flex-wrap justify-between gap-x-4">
          <button type="button" className={LINK} onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
            {mode === 'signin' ? 'Créer un compte' : 'J\'ai déjà un compte'}
          </button>
          {mode === 'signin' && (
            <button type="button" className={LINK} onClick={() => setMode('reset')}>
              Mot de passe oublié
            </button>
          )}
        </div>
      )}
    </form>
  )
}
