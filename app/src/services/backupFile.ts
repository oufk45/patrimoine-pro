import type { Portfolio } from '../types'
import { parseDocument, SchemaError, toDocument } from './schema'

const MAX_BYTES = 5_000_000

interface HostDownloads {
  save(file: { filename: string; data: string }): Promise<unknown>
}
declare global {
  interface Window {
    /** Présent seulement dans l'aperçu claude.ai, où <a download> est bloqué */
    claude?: { use(name: 'downloads'): Promise<HostDownloads | null> }
  }
}

function localDay() {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

async function saveJson(data: unknown, name: string): Promise<void> {
  const filename = `${name}-${localDay()}.json`
  const json = JSON.stringify(data, null, 2)
  if (window.claude?.use) {
    const downloads = await window.claude.use('downloads')
    if (!downloads) throw new Error('Export indisponible dans cet aperçu.')
    await downloads.save({ filename, data: json })
    return
  }
  const file = new File([json], filename, { type: 'application/json' })
  // iPhone : feuille de partage, avec « Enregistrer dans Fichiers »
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] })
    return
  }
  const url = URL.createObjectURL(file)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const exportPortfolio = (portfolio: Portfolio) => saveJson(toDocument(portfolio), 'patrimoinepro')
export const exportBackup = (raw: unknown) => saveJson(raw, 'patrimoinepro-secours')

/** Lit et valide entièrement un fichier, sans rien modifier */
export async function readPortfolioFile(file: File): Promise<Portfolio> {
  if (file.size > MAX_BYTES) throw new SchemaError('Fichier trop volumineux (5 Mo au maximum).')
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    throw new SchemaError('Ce fichier n\'est pas un JSON valide.')
  }
  return parseDocument(raw)
}
