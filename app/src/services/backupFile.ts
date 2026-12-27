import { isEmptyBudget } from '../lib/budget'
import type { Budget, Portfolio } from '../types'
import { parseBudget } from './budgetStore'
import { APP_MARK, parseDocument, SchemaError, toDocument } from './schema'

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

/** Contenu d'un fichier : le portefeuille, le budget, ou les deux. Ce qui est absent n'est pas touché à l'import */
export interface ImportedFile {
  portfolio?: Portfolio
  budget?: Budget
}

export const exportData = (portfolio: Portfolio, budget: Budget | null) =>
  saveJson({ ...toDocument(portfolio), ...(budget && !isEmptyBudget(budget) && { budget }) }, 'patrimoinepro')
export const exportBackup = (raw: unknown) => saveJson(raw, 'patrimoinepro-secours')

/** Lit et valide entièrement un fichier, sans rien modifier */
export async function readImportFile(file: File): Promise<ImportedFile> {
  if (file.size > MAX_BYTES) throw new SchemaError('Fichier trop volumineux (5 Mo au maximum).')
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    throw new SchemaError('Ce fichier n\'est pas un JSON valide.')
  }
  const { app, positions, budget } = (raw ?? {}) as { app?: unknown; positions?: unknown; budget?: unknown }
  if (app === APP_MARK && budget !== undefined) {
    const parsed = parseBudget(budget)
    return positions === undefined ? { budget: parsed } : { portfolio: parseDocument(raw), budget: parsed }
  }
  return { portfolio: parseDocument(raw) }
}
