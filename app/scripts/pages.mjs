// Copie dist/ à la racine du dépôt, servie par GitHub Pages
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs'

const root = new URL('../../', import.meta.url)
if (!existsSync(new URL('.nojekyll', root))) throw new Error('Racine du dépôt introuvable : lancez ce script depuis app/ dans le dépôt.')
rmSync(new URL('assets', root), { recursive: true, force: true })
for (const name of readdirSync(root)) if (/^workbox-.*\.js$/.test(name)) rmSync(new URL(name, root))
cpSync(new URL('../dist', import.meta.url), root, { recursive: true })
