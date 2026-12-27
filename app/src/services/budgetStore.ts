import { EMPTY_BUDGET } from '../lib/budget'
import type { Budget, BudgetLine, Debt } from '../types'
import { kv } from './kvStore'
import { amount, fail, list, object, string, unique } from './schema'

const KEY = 'budget'

function flag(v: unknown, path: string) {
  return v === undefined || typeof v === 'boolean' ? v : fail(path, 'vrai ou faux attendu')
}

function parseLines(raw: unknown, path: string): BudgetLine[] {
  const lines = list(raw, path).map((item, i) => {
    const at = `${path}[${i}]`
    const o = object(item, at)
    const line: BudgetLine = {
      id: string(o.id, `${at}.id`, 64),
      name: string(o.name, `${at}.name`, 60),
      amount: amount(o.amount, `${at}.amount`),
    }
    for (const key of ['paid', 'saving', 'once'] as const) if (flag(o[key], `${at}.${key}`)) line[key] = true
    return line
  })
  unique(lines.map((l) => l.id), path)
  return lines
}

/** Valide un budget entier ; lève SchemaError au premier écart */
export function parseBudget(raw: unknown): Budget {
  const o = object(raw, 'budget')
  if (o.version !== 1) fail('budget.version', 'version 1 attendue')
  const months: Budget['months'] = {}
  for (const [key, value] of Object.entries(object(o.months, 'budget.months'))) {
    const at = `budget.months.${key}`
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) fail(at, 'mois AAAA-MM attendu')
    const month = object(value, at)
    months[key] = { incomes: parseLines(month.incomes, `${at}.incomes`), charges: parseLines(month.charges, `${at}.charges`) }
  }
  const debts = list(o.debts, 'budget.debts').map((item, i): Debt => {
    const at = `budget.debts[${i}]`
    const d = object(item, at)
    return {
      id: string(d.id, `${at}.id`, 64),
      name: string(d.name, `${at}.name`, 60),
      amount: amount(d.amount, `${at}.amount`),
      repaid: amount(d.repaid, `${at}.repaid`),
    }
  })
  unique(debts.map((d) => d.id), 'budget.debts')
  return { version: 1, months, debts }
}

/** Budget enregistré sur l'appareil ; il n'est pas envoyé à Supabase. Un contenu illisible rejette sans être écrasé */
export const budgetStore = {
  load: async () => read(await kv.get(KEY)),
  update: async (change: (current: Budget) => Budget) => (await kv.update<unknown>(KEY, (raw) => change(read(raw)))) as Budget,
}

const read = (raw: unknown) => (raw === undefined ? EMPTY_BUDGET : parseBudget(raw))
