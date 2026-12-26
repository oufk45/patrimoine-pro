import { formatPct, formatSignedPct } from '../lib/format'
import type { PortfolioSummary } from '../lib/portfolioSummary'
import type { MessageBlock } from '../types'

/**
 * Contrat de l'assistant. Pour ouvrir le chat libre : écrire un fournisseur qui envoie
 * `{ question, summary }` à une Edge Function Supabase (la clé de l'API Claude reste côté
 * serveur) et le passer à `<App assistant={...}>`. L'UI ne change pas.
 */
export interface AssistantProvider {
  ask(question: string, summary: PortfolioSummary): Promise<MessageBlock[]>
}

export const QUICK_PROMPTS = ['Analyser ma répartition', 'Détecter les doublons ETF', 'Préparer mon versement du mois']

/** Montant encodé [[eur:123.45]] : l'affichage le masque en mode confidentialité */
const eur = (n: number) => `[[eur:${n.toFixed(2)}]]`
const text = (t: string): MessageBlock => ({ type: 'text', text: t })

function analyse(s: PortfolioSummary): MessageBlock[] {
  if (s.netWorthEur <= 0) return [text('Votre portefeuille est vide : ajoutez une première ligne avec le bouton « + ».')]
  const regions = [...s.regions].sort((a, b) => b.share - a.share).filter((r) => r.share > 0)
  const stocks = s.positions.filter((p) => p.assetClass === 'STOCK')
  const topTwo = stocks.slice(0, 2)
  const rows = (items: { label: string; share: number }[]): MessageBlock => ({
    type: 'rows',
    rows: items.filter((i) => i.share > 0).map((i) => ({ label: i.label, value: formatPct(i.share), share: i.share })),
  })
  const blocks = [
    text(
      `Patrimoine net : **${eur(s.netWorthEur)}**${s.latentGainPct === null ? '' : `, dont ${eur(s.latentGainEur)} de plus-value latente (${formatSignedPct(s.latentGainPct)})`}.`,
    ),
    text('**Par enveloppe**'),
    rows(s.envelopes),
    text('**Par classe d\'actifs**'),
    rows(s.assetClasses),
  ]
  if (regions.length)
    blocks.push(
      text(
        `**Géographie.** ${regions.slice(0, 2).map((r) => `${r.label} ${formatPct(r.share)}`).join(', ')} du patrimoine, ETF décomposés par pays.`,
      ),
    )
  if (topTwo.length === 2)
    blocks.push(
      text(
        `**Concentration.** ${topTwo.map((p) => p.name).join(' et ')} pèsent ensemble ${formatPct(topTwo[0].weight + topTwo[1].weight)} du patrimoine. Diriger les prochains versements vers les ETF diluerait ce risque sans rien vendre.`,
      ),
    )
  return blocks
}

function overlaps(s: PortfolioSummary): MessageBlock[] {
  if (!s.etfOverlaps.length) return [text('Aucun recouvrement notable entre vos ETF actuels.')]
  const main = s.etfOverlaps.filter((o) => o.kind === 'strong')
  const same = s.etfOverlaps.filter((o) => o.kind === 'same-index')
  const light = s.etfOverlaps.filter((o) => o.kind === 'light')
  return [
    ...main.map((o) =>
      text(
        `**Doublon important : ${o.names.join(' et ')}.** Environ ${eur(o.amountEur)} sont investis dans les mêmes pays, soit ${formatPct(o.share)} du plus petit des deux.`,
      ),
    ),
    ...same.map((o) =>
      text(`**Même ETF sur plusieurs comptes : ${o.names[0]}.** ${eur(o.amountEur)} en double. Côté CTO, les gains sont imposés à la vente.`),
    ),
    ...(light.length
      ? [
          text('**Recouvrements légers**'),
          { type: 'rows' as const, rows: light.map((o) => ({ label: o.names.join(' / '), value: eur(o.amountEur) })) },
        ]
      : []),
    text(
      main.length
        ? 'Un doublon voulu n\'est pas une erreur : il surpondère simplement une zone. Pour le réduire sans vendre, baissez la cible de l\'un des deux dans l\'onglet Stratégie. Estimation par pays, pas ligne à ligne.'
        : 'Rien à corriger en priorité. Estimation par pays, pas ligne à ligne.',
    ),
  ]
}

function contribution(s: PortfolioSummary): MessageBlock[] {
  const { amountEur, mode, lines, missingCashEur } = s.contribution
  if (!lines.length) return [text('Ajoutez d\'abord un ETF sur votre PEA pour préparer un versement.')]
  if (amountEur <= 0) return [text('Indiquez un montant à investir dans l\'onglet Stratégie.')]
  const late = [...lines].sort((a, b) => b.target - b.current - (a.target - a.current))[0]
  return [
    text(`Versement de **${eur(amountEur)}**, mode **${mode === 'soft' ? 'rééquilibrage doux' : 'standard'}** :`),
    {
      type: 'rows',
      rows: lines.filter((l) => l.amount > 0).map((l) => ({ label: l.name, value: eur(l.amount), share: l.amount / amountEur })),
    },
    ...(late.target - late.current > 0.01
      ? [
          text(
            `**Le plus en retard :** ${late.name}, à ${formatPct(late.current)} de vos ETF pour une cible de ${formatPct(late.target)}.${mode === 'standard' ? ' Le mode « Rééquilibrage doux » le renforcerait.' : ''}`,
          ),
        ]
      : []),
    text(
      missingCashEur > 0
        ? `Vos liquidités sont de ${eur(s.cashEur)} : prévoyez un virement de **${eur(missingCashEur)}**.`
        : `Vos liquidités (${eur(s.cashEur)}) couvrent ce versement.`,
    ),
    text('Pour l\'enregistrer : onglet Stratégie, « Enregistrer ce plan ».'),
  ]
}

function performance(s: PortfolioSummary): MessageBlock[] {
  const ranked = s.positions.filter((p) => p.perf !== null).sort((a, b) => b.perf! - a.perf!)
  if (!ranked.length) return [text('Aucun titre en portefeuille pour calculer une performance.')]
  return [
    text(`Plus-value latente : **${eur(s.latentGainEur)}** (${formatSignedPct(s.latentGainPct ?? 0)}), dividendes non compris.`),
    { type: 'rows', rows: ranked.map((p) => ({ label: `${p.name} (${p.envelope})`, value: formatSignedPct(p.perf!) })) },
  ]
}

/** Analyses locales par règles : aucun appel réseau, aucun modèle d'IA */
export class LocalAssistant implements AssistantProvider {
  async ask(question: string, summary: PortfolioSummary) {
    const q = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    if (/doublon|recouvr|chevauch/.test(q)) return overlaps(summary)
    if (/versement|dca|achat|achet|apport|investir/.test(q)) return contribution(summary)
    if (/perf|gain|perte|plus-value|plus value/.test(q)) return performance(summary)
    if (/repart|analy|diversi|zone|risque|expos/.test(q)) return analyse(summary)
    return [
      text(
        'Je sais analyser votre **répartition**, repérer les **doublons** entre ETF, préparer votre **versement** et résumer vos **performances**. Le chat libre demandera une connexion à une IA.',
      ),
    ]
  }
}
