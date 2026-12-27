import type { Budget, BudgetLine, BudgetMonth, Debt } from '../types'

export const EMPTY_BUDGET: Budget = { version: 1, months: {}, debts: [] }
const EMPTY_MONTH: BudgetMonth = { incomes: [], charges: [] }

export const isEmptyBudget = (b: Budget) => !Object.keys(b.months).length && !b.debts.length

/** Clé « 2026-12 », dans le fuseau de l'appareil ; l'ordre alphabétique est l'ordre des mois */
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const toDate = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1)
export function shiftMonth(key: string, by: number) {
  const d = toDate(key)
  return monthKey(new Date(d.getFullYear(), d.getMonth() + by, 1))
}
export const monthLabel = (key: string) => toDate(key).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

/** Ligne reprise le mois suivant : décochée, et à zéro si elle était ponctuelle */
function carry({ paid, once, ...line }: BudgetLine): BudgetLine {
  return once ? { ...line, amount: 0 } : line
}

/** Mois enregistré, sinon repris du dernier mois connu avant lui (rien n'est écrit tant qu'on n'y touche pas) */
export function monthOf(budget: Budget, key: string): BudgetMonth {
  if (budget.months[key]) return budget.months[key]
  const previous = Object.keys(budget.months).filter((k) => k < key).sort().pop()
  if (!previous) return EMPTY_MONTH
  const { incomes, charges } = budget.months[previous]
  return { incomes: incomes.map(carry), charges: charges.map(carry) }
}

export type LineGroup = keyof BudgetMonth

const upsert = <T extends { id: string }>(items: T[], item: T) =>
  items.some((i) => i.id === item.id) ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item]

function editGroup(budget: Budget, key: string, group: LineGroup, edit: (lines: BudgetLine[]) => BudgetLine[]): Budget {
  const month = monthOf(budget, key)
  return { ...budget, months: { ...budget.months, [key]: { ...month, [group]: edit(month[group]) } } }
}

export const saveLine = (b: Budget, key: string, group: LineGroup, line: BudgetLine) => editGroup(b, key, group, (l) => upsert(l, line))
export const removeLine = (b: Budget, key: string, group: LineGroup, id: string) =>
  editGroup(b, key, group, (l) => l.filter((x) => x.id !== id))
export const setPaid = (b: Budget, key: string, id: string, paid: boolean) =>
  editGroup(b, key, 'charges', (l) => l.map((x) => (x.id === id ? { ...x, paid } : x)))

export const saveDebt = (b: Budget, debt: Debt): Budget => ({ ...b, debts: upsert(b.debts, debt) })
export const removeDebt = (b: Budget, id: string): Budget => ({ ...b, debts: b.debts.filter((d) => d.id !== id) })

/** Somme en centimes : 0,1 + 0,2 reste 0,3 */
const cents = (n: number) => Math.round(n * 100)
const total = (lines: BudgetLine[]) => lines.reduce((sum, l) => sum + cents(l.amount), 0)

export function summarizeMonth({ incomes, charges }: BudgetMonth) {
  const income = total(incomes)
  const saving = total(charges.filter((c) => c.saving))
  const paidBills = total(charges.filter((c) => !c.saving && c.paid))
  const dueBills = total(charges.filter((c) => !c.saving && !c.paid))
  const paid = total(charges.filter((c) => c.paid))
  const planned = saving + paidBills + dueBills
  return {
    income: income / 100,
    planned: planned / 100,
    saving: saving / 100,
    paidBills: paidBills / 100,
    dueBills: dueBills / 100,
    /** Ce qui restera une fois toutes les charges réglées ; négatif si le mois ne passe pas */
    free: (income - planned) / 100,
    /** Revenus moins ce qui est déjà coché */
    available: (income - paid) / 100,
    toPay: (planned - paid) / 100,
  }
}

export const remaining = (d: Debt) => Math.max(0, cents(d.amount) - cents(d.repaid)) / 100
export const totalRemaining = (debts: Debt[]) => debts.reduce((sum, d) => sum + cents(remaining(d)), 0) / 100
