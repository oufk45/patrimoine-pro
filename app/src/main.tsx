import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PrivacyProvider } from './context/PrivacyContext'
import './index.css'
import { Root } from './Root'
import { applyTheme } from './services/appearance'
import { LocalAssistant } from './services/assistant'
import { LocalRepository } from './services/localRepository'
import { readPreference } from './services/preferences'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey } = import.meta.env

applyTheme(readPreference('theme'))

const local = new LocalRepository()
const cloud = url && anonKey ? import('./services/supabaseCloud').then((m) => m.createSupabaseCloud(url, anonKey, local)) : null
// Chat libre : remplacer par un fournisseur qui appelle une Edge Function
const assistant = new LocalAssistant()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrivacyProvider>
      <Root local={local} cloud={cloud} assistant={assistant} />
    </PrivacyProvider>
  </StrictMode>,
)
