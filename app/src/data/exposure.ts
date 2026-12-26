import type { ExposureId, Region } from '../types'

/**
 * Transparence géographique APPROXIMATIVE des supports, par pays (code ISO alpha-2, total 1).
 * - World : 70 % US / 20 % Europe / 6 % Japon / 4 % autres, ventilés selon la taille des marchés
 * - Émergents : cinq premiers pays d'après la fiche MSCI Emerging Markets du 30 juin 2026
 * - Actions : pays du siège, pas celui du chiffre d'affaires
 */
type Weights = Record<string, number>

const scale = (weights: Weights, total: number): Weights => {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0)
  return Object.fromEntries(Object.entries(weights).map(([country, w]) => [country, (w / sum) * total]))
}

const EUROPE = { GB: 3.5, FR: 2.5, CH: 2.3, DE: 2.3, NL: 1.2, ES: 0.9, IT: 0.8, SE: 0.8, DK: 0.4, FI: 0.3, BE: 0.3, NO: 0.2, IE: 0.1, AT: 0.1, PT: 0.1 }
const OTHER_DEVELOPED = { CA: 3.3, AU: 1.6, HK: 0.5, SG: 0.4, IL: 0.3, NZ: 0.05 }
const EMERGING = {
  ...{ TW: 27.3, KR: 23.7, CN: 19, IN: 11.1, BR: 3.8 },
  ...scale({ ZA: 3.5, SA: 2.7, MX: 2, AE: 1.3, MY: 1.1, PL: 1.1, ID: 1, TH: 1, KW: 0.7, QA: 0.6, GR: 0.6, TR: 0.5, CL: 0.5, PH: 0.4, PE: 0.4, HU: 0.3, CZ: 0.2, CO: 0.1, EG: 0.1 }, 15.1),
}

export const EXPOSURES: Record<ExposureId, { label: string; weights: Weights }> = {
  US: { label: 'États-Unis', weights: { US: 1 } },
  WORLD: {
    label: 'Monde développé (MSCI World)',
    weights: { US: 0.7, ...scale(EUROPE, 0.2), JP: 0.06, ...scale(OTHER_DEVELOPED, 0.04) },
  },
  EUROPE: { label: 'Europe', weights: scale(EUROPE, 1) },
  EMERGING: { label: 'Marchés émergents', weights: scale(EMERGING, 1) },
  JAPAN: { label: 'Japon', weights: { JP: 1 } },
  FRANCE: { label: 'France', weights: { FR: 1 } },
  GERMANY: { label: 'Allemagne', weights: { DE: 1 } },
  UK: { label: 'Royaume-Uni', weights: { GB: 1 } },
  SWITZERLAND: { label: 'Suisse', weights: { CH: 1 } },
  NETHERLANDS: { label: 'Pays-Bas', weights: { NL: 1 } },
  OTHER: { label: 'Autres pays développés', weights: scale(OTHER_DEVELOPED, 1) },
}
export const EXPOSURE_IDS = Object.keys(EXPOSURES) as ExposureId[]

const REGION_BY_COUNTRY = new Map<string, Region>([
  ['US', 'US'],
  ['JP', 'JAPAN'],
  ...Object.keys(EUROPE).map((c) => [c, 'EUROPE'] as const),
  ...Object.keys(OTHER_DEVELOPED).map((c) => [c, 'OTHER'] as const),
  ...Object.keys(EMERGING).map((c) => [c, 'EMERGING'] as const),
])
export const regionOf = (country: string) => REGION_BY_COUNTRY.get(country)

const names = new Intl.DisplayNames(['fr'], { type: 'region' })
/** Noms courts là où le nom officiel est trop long pour un téléphone */
const SHORT: Record<string, string> = { HK: 'Hong Kong', AE: 'Émirats arabes unis' }
export const countryName = (country: string) => SHORT[country] ?? names.of(country) ?? country
