const eur2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const pct = (digits: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits })
const pct1 = pct(1)
const pct2 = pct(2)
const signedPct = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
})

export const MASK = '•••• €'

export const formatEur = (n: number, round = false) => (round ? eur0 : eur2).format(n)
export const formatPct = (n: number, digits: 1 | 2 = 1) => (digits === 2 ? pct2 : pct1).format(n)
export const formatSignedPct = (n: number) => signedPct.format(n)

export const formatDay = (t: number) =>
  new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
export const formatStamp = (t: number) =>
  new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** « 1 234,56 » → 1234.56 ; null si la saisie n'est pas un montant positif */
export function parseAmount(input: string): number | null {
  const clean = input.replace(/[\s€]/g, '').replace(',', '.')
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return null
  return Math.round(Number(clean) * 100) / 100
}

export const toInput = (n: number) => n.toFixed(2).replace('.', ',')
