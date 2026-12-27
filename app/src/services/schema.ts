import type { AssetClass, Envelope, Operation, Portfolio, Position } from '../types'
import { EXPOSURE_IDS } from '../data/exposure'
import { ensureOpening, replay } from '../lib/journal'

/** À incrémenter à chaque changement de forme, avec la migration correspondante */
export const SCHEMA_VERSION = 2
export const APP_MARK = 'patrimoinepro'

export interface PortfolioDocument extends Portfolio {
  app: typeof APP_MARK
  schemaVersion: number
  exportedAt: string
}

export class SchemaError extends Error {}
/** Données écrites par une version plus récente : à ne surtout pas écraser */
export class NewerSchemaError extends SchemaError {}

type Raw = Record<string, unknown>
/** `MIGRATIONS[n]` transforme un document de version n en version n + 1 */
type Migrations = Record<number, (doc: Raw) => Raw>

const FRENCH_SEEDS = ['ai', 'tte', 'bnp', 'aca', 'cs', 'al2si']
const MIGRATIONS: Migrations = {
  // v2 : `regions` (parts par zone) devient `exposure` (profil par pays)
  1: (doc) => ({
    ...doc,
    positions: list(doc.positions, 'positions').map((raw, i) => {
      const { regions, ...position } = object(raw, `positions[${i}]`)
      if (regions === undefined) return position
      const zones = Object.keys(object(regions, `positions[${i}].regions`))
      const single = FRENCH_SEEDS.includes(String(position.id)) ? 'FRANCE' : zones[0]
      return { ...position, exposure: zones.length > 1 ? 'WORLD' : single }
    }),
  }),
}

const ENVELOPES: Envelope[] = ['PEA', 'CTO', 'CRYPTO', 'CASH']
const CLASSES: AssetClass[] = ['ETF', 'STOCK', 'CRYPTO', 'CASH']
const MAX_AMOUNT = 1e12

export function fail(path: string, expected: string): never {
  throw new SchemaError(`${path} : ${expected}.`)
}
export function object(v: unknown, path: string): Raw {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Raw) : fail(path, 'objet attendu')
}
export function list(v: unknown, path: string): unknown[] {
  return Array.isArray(v) ? v : fail(path, 'liste attendue')
}
export function string(v: unknown, path: string, max: number): string {
  return typeof v === 'string' && v.trim() && v.length <= max ? v : fail(path, `texte de 1 à ${max} caractères attendu`)
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[], path: string): T {
  return allowed.includes(v as T) ? (v as T) : fail(path, `valeur attendue parmi ${allowed.join(', ')}`)
}
export function amount(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MAX_AMOUNT) return fail(path, 'montant positif attendu')
  return Math.abs(v * 100 - Math.round(v * 100)) < 1e-3 ? v : fail(path, 'deux décimales au maximum')
}
function isoDate(v: unknown, path: string): string {
  const t = typeof v === 'string' ? Date.parse(v) : NaN
  return !Number.isNaN(t) && new Date(t).toISOString() === v ? (v as string) : fail(path, 'date ISO 8601 UTC attendue')
}
export function unique(ids: string[], path: string) {
  if (new Set(ids).size !== ids.length) fail(path, 'identifiants en double')
}

function parsePosition(raw: unknown, path: string): Position {
  const o = object(raw, path)
  const position: Position = {
    id: string(o.id, `${path}.id`, 64),
    name: string(o.name, `${path}.name`, 60),
    tag: string(o.tag, `${path}.tag`, 4),
    envelope: oneOf(o.envelope, ENVELOPES, `${path}.envelope`),
    assetClass: oneOf(o.assetClass, CLASSES, `${path}.assetClass`),
    value: amount(o.value, `${path}.value`),
    cost: amount(o.cost, `${path}.cost`),
  }
  if ((position.envelope === 'CASH') !== (position.assetClass === 'CASH')) fail(path, 'enveloppe et classe incompatibles')
  if (o.exposure !== undefined) position.exposure = oneOf(o.exposure, EXPOSURE_IDS, `${path}.exposure`)
  return position
}

function parseOperation(raw: unknown, path: string): Operation {
  const o = object(raw, path)
  const op: Operation = {
    id: string(o.id, `${path}.id`, 80),
    date: isoDate(o.date, `${path}.date`),
    type: oneOf(o.type, ['deposit', 'valuation'] as const, `${path}.type`),
    account: oneOf(o.account, ENVELOPES, `${path}.account`),
    assetId: string(o.assetId, `${path}.assetId`, 64),
    amountEur: amount(o.amountEur, `${path}.amountEur`),
  }
  if (o.note !== undefined) op.note = string(o.note, `${path}.note`, 200)
  return op
}

/** Migre puis valide un document entier ; lève SchemaError au premier écart */
export function parseDocument(input: unknown, migrations = MIGRATIONS, target = SCHEMA_VERSION): Portfolio {
  let doc = object(input, 'Fichier')
  if (doc.app !== APP_MARK) fail('Fichier', 'ce n\'est pas un export PatrimoinePro')
  const version = doc.schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) fail('schemaVersion', 'numéro de version attendu')
  if ((version as number) > target)
    throw new NewerSchemaError('Ces données viennent d\'une version plus récente de l\'application.')
  for (let v = version as number; v < target; v++) {
    if (!migrations[v]) fail('schemaVersion', `migration depuis la version ${v} inconnue`)
    doc = migrations[v](doc)
  }

  const exportedAt = isoDate(doc.exportedAt, 'exportedAt')
  const positions = list(doc.positions, 'positions').map((p, i) => parsePosition(p, `positions[${i}]`))
  const operations = list(doc.operations, 'operations').map((o, i) => parseOperation(o, `operations[${i}]`))
  unique(positions.map((p) => p.id), 'positions')
  unique(operations.map((o) => o.id), 'operations')

  const byId = new Map(positions.map((p) => [p.id, p]))
  for (const op of operations) {
    const p = byId.get(op.assetId)
    if (p && p.envelope !== op.account) fail(`Opération ${op.id}`, `compte différent de celui de ${p.name}`)
  }
  const portfolio = ensureOpening({ positions, operations }, exportedAt)
  const values = replay(portfolio.operations)
  for (const p of positions)
    if (Math.abs((values.get(p.id) ?? 0) - p.value) > 0.005) fail(p.name, 'la valeur ne correspond pas au journal')
  return portfolio
}

export const toDocument = ({ positions, operations }: Portfolio): PortfolioDocument => ({
  app: APP_MARK,
  schemaVersion: SCHEMA_VERSION,
  exportedAt: new Date().toISOString(),
  positions,
  operations,
})
