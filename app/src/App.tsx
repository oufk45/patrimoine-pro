import { useEffect, useMemo, useRef, useState } from 'react'
import { PlanForm } from './components/PlanForm'
import { DataSheet } from './components/DataSheet'
import { EditForm, type Edit } from './components/EditForm'
import { Header } from './components/Header'
import { PositionDetail } from './components/PositionDetail'
import { TabBar } from './components/TabBar'
import { Sheet } from './components/ui/Sheet'
import { Toast } from './components/ui/Toast'
import { usePortfolio } from './hooks/usePortfolio'
import { planContribution } from './lib/dca'
import { syncPlan } from './lib/finance'
import { newId, newOperation } from './lib/journal'
import { totalValue } from './lib/portfolio'
import { buildPortfolioSummary } from './lib/portfolioSummary'
import type { AssistantProvider } from './services/assistant'
import type { CloudService, CloudSession } from './services/cloud'
import type { PortfolioRepository } from './services/portfolioRepository'
import { usePreference } from './services/preferences'
import { AssistantTab } from './tabs/AssistantTab'
import { DashboardTab } from './tabs/DashboardTab'
import { StrategyTab } from './tabs/StrategyTab'
import type { ChatMessage, Portfolio, SheetState } from './types'

interface Notice {
  id: number
  text: string
  /** État à restaurer avec « Annuler » */
  previous?: Portfolio
}

const EMPTY: Portfolio = { positions: [], operations: [] }

interface Props {
  repository: PortfolioRepository
  assistant: AssistantProvider
  cloud?: { service: CloudService; session: CloudSession }
}

export default function App({ repository, assistant, cloud }: Props) {
  const { state, error, retry, commit, replaceAll } = usePortfolio(repository)
  const portfolio = state?.portfolio ?? EMPTY
  const { positions } = portfolio

  const [tab, setTab] = usePreference('tab')
  const [filter, setFilter] = usePreference('filter')
  const [period, setPeriod] = usePreference('period')
  const [savedDca, setDca] = usePreference('dca')
  const [dcaMode, setDcaMode] = usePreference('dcaMode')
  const [fire, setFire] = usePreference('fire')
  const [fireExpenses, setFireExpenses] = usePreference('fireExpenses')
  const dca = useMemo(() => syncPlan(savedDca, positions), [savedDca, positions])
  const dcaLines = useMemo(() => planContribution(dca, dcaMode, positions), [dca, dcaMode, positions])
  // Le dernier point du graphique avance avec chaque écriture
  const now = useMemo(() => Date.now(), [portfolio])

  const [sheet, setSheet] = useState<SheetState | null>(null)
  // Lien « mot de passe oublié » ou session fermée : on ouvre directement le compte
  const accountNeeded = cloud?.session.recovering || cloud?.session.expired
  useEffect(() => {
    if (accountNeeded) setSheet({ kind: 'data' })
  }, [accountNeeded])
  const [notice, setNotice] = useState<Notice | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [thinking, setThinking] = useState(false)

  const nextId = useRef(1)
  useEffect(() => {
    // Accolades nécessaires : scrollTo renvoie une promesse dans les navigateurs récents
    window.scrollTo(0, 0)
  }, [tab])

  /** Enregistre, puis confirme avec « Annuler » ; en cas d'échec rien ne change à l'écran */
  const save = async (write: () => Promise<void>, text: string, undoable = true): Promise<boolean> => {
    const previous = undoable ? portfolio : undefined
    try {
      await write()
      setNotice({ id: nextId.current++, text, previous })
      return true
    } catch {
      setNotice({ id: nextId.current++, text: 'Enregistrement impossible, rien n\'a changé' })
      return false
    }
  }

  const submitEdit = (edit: Edit) => {
    if (edit.mode === 'create') {
      const { value, ...position } = { ...edit.position, id: newId() }
      return save(
        () => commit({ create: [position], operations: [newOperation('valuation', position, value, edit.note)] }),
        `${position.name} ajouté`,
      )
    }
    const target = positions.find((p) => p.id === edit.id)!
    return edit.mode === 'update'
      ? save(
          () =>
            commit({
              costs: [{ assetId: target.id, cost: edit.cost }],
              operations: [newOperation('valuation', target, edit.value, edit.note)],
            }),
          `${target.name} mis à jour`,
        )
      : save(
          () => commit({ operations: [newOperation('deposit', target, edit.amount, edit.note)] }),
          `Apport ajouté sur ${target.name}`,
        )
  }

  const submitPlan = (amounts: { id: string; amount: number }[]) => {
    const date = new Date().toISOString()
    const operations = amounts.flatMap(({ id, amount }) => {
      const target = positions.find((p) => p.id === id)
      return target ? [newOperation('deposit', target, amount, 'Plan mensuel', date)] : []
    })
    return save(() => commit({ operations }), 'Versement du mois enregistré')
  }

  const ask = async (question: string) => {
    if (thinking) return
    const add = (role: ChatMessage['role'], blocks: ChatMessage['blocks']) =>
      setMessages((m) => [...m, { id: nextId.current++, role, blocks }])
    add('user', [{ type: 'text', text: question }])
    setThinking(true)
    try {
      add('assistant', await assistant.ask(question, buildPortfolioSummary(positions, dca, dcaMode)))
    } catch {
      add('assistant', [{ type: 'text', text: 'L\'assistant ne répond pas. Réessayez dans un instant.' }])
    } finally {
      setThinking(false)
    }
  }

  const detail = sheet?.kind === 'detail' ? positions.find((p) => p.id === sheet.positionId) : undefined

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <div className="status-area glass" aria-hidden />
      <Header tab={tab} state={state} onOpenData={() => setSheet({ kind: 'data' })} />

      <main key={tab} className="fade-in flex flex-1 flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+var(--dock)+28px)]">
        {!state && error && (
          <section role="alert" className="mt-3 surface p-5">
            <h2 className="text-lg font-semibold tracking-tight">Portefeuille inaccessible</h2>
            <p className="mt-1.5 text-[15px] text-muted">{error}</p>
            <button type="button" onClick={retry} className="mt-5 min-h-13 w-full rounded-2xl bg-primary font-semibold text-on-primary active:opacity-80">
              Réessayer
            </button>
            {cloud && (
              <button
                type="button"
                onClick={() => void cloud.service.signOut().catch(retry)}
                className="mt-2 min-h-12 w-full text-[15px] font-medium text-muted"
              >
                Se déconnecter
              </button>
            )}
          </section>
        )}
        {state && tab === 'home' && (
          <DashboardTab
            portfolio={portfolio}
            now={now}
            filter={filter}
            onFilter={setFilter}
            period={period}
            onPeriod={setPeriod}
            onSelect={(positionId) => setSheet({ kind: 'detail', positionId })}
            onAdd={(targetId) => setSheet({ kind: 'edit', mode: 'create', targetId })}
            onImport={() => setSheet({ kind: 'data' })}
          />
        )}
        {state && tab === 'strategy' && (
          <StrategyTab
            dca={{
              plan: dca,
              mode: dcaMode,
              lines: dcaLines,
              onPlan: setDca,
              onMode: setDcaMode,
              onSave: () => setSheet({ kind: 'plan' }),
            }}
            fire={{
              capital: totalValue(positions),
              inputs: fire,
              expenses: fireExpenses,
              onChange: setFire,
              onExpenses: setFireExpenses,
            }}
          />
        )}
        {state && tab === 'assistant' && <AssistantTab messages={messages} thinking={thinking} onAsk={ask} />}
      </main>

      <TabBar active={tab} onChange={setTab} onAdd={() => state && setSheet({ kind: 'edit', mode: 'update' })} />

      {notice && (
        <Toast
          key={notice.id}
          text={notice.text}
          raised={tab === 'assistant'}
          onUndo={
            notice.previous && (() => void save(() => replaceAll(notice.previous!), 'Modification annulée', false))
          }
          onDone={() => setNotice(null)}
        />
      )}

      {state && sheet && (
        <Sheet label={detail ? detail.name : sheet.kind === 'data' ? 'Réglages' : 'Ajout rapide'} onClose={() => setSheet(null)}>
          {(close) =>
            detail ? (
              <PositionDetail
                position={detail}
                total={totalValue(positions)}
                operations={portfolio.operations.filter((op) => op.assetId === detail.id).reverse()}
                onUpdate={() => setSheet({ kind: 'edit', mode: 'update', targetId: detail.id })}
                onContribute={() => setSheet({ kind: 'edit', mode: 'contribution', targetId: detail.id })}
                onDelete={async (purgeHistory) => {
                  const remove = { assetId: detail.id, purgeHistory }
                  if (await save(() => commit({ remove }), `${detail.name} supprimé`)) close()
                }}
              />
            ) : sheet.kind === 'edit' ? (
              <EditForm
                positions={positions}
                initialMode={sheet.mode}
                initialTarget={sheet.targetId}
                onSubmit={async (edit) => {
                  const saved = await submitEdit(edit)
                  if (saved) close()
                  return saved
                }}
              />
            ) : sheet.kind === 'plan' ? (
              <PlanForm
                lines={dcaLines}
                onSubmit={async (amounts) => {
                  const saved = await submitPlan(amounts)
                  if (saved) close()
                  return saved
                }}
              />
            ) : sheet.kind === 'data' ? (
              <DataSheet
                state={state}
                cloud={cloud}
                onReadBackup={() => repository.readBackup()}
                onReplace={async (next) => {
                  const saved = await save(() => replaceAll(next), 'Données importées')
                  if (saved) close()
                  return saved
                }}
              />
            ) : null
          }
        </Sheet>
      )}
    </div>
  )
}
