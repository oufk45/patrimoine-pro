import { ArrowUp, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { usePrivacy } from '../context/PrivacyContext'
import { QUICK_PROMPTS } from '../services/assistant'
import type { ChatMessage, MessageBlock } from '../types'

/** Rend **gras** et [[eur:12.34]], ce dernier respectant le mode confidentialité */
function RichText({ text }: { text: string }) {
  const { eur } = usePrivacy()
  const plain = text.replace(/\[\[eur:(-?[\d.]+)\]\]/g, (_, n) => eur(Number(n)))
  return plain.split('**').map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

function Block({ block }: { block: MessageBlock }) {
  if (block.type === 'text')
    return (
      <p className="leading-relaxed">
        <RichText text={block.text} />
      </p>
    )
  return (
    <ul className="flex flex-col gap-2.5 rounded-2xl bg-bg/60 p-3.5">
      {block.rows.map((row) => (
        <li key={row.label}>
          <div className="flex justify-between gap-3 text-[15px]">
            <span>{row.label}</span>
            <span className="font-semibold whitespace-nowrap tabular-nums">
              <RichText text={row.value} />
            </span>
          </div>
          {row.share !== undefined && <div className="mt-1.5 h-1.5 rounded-r bg-etf" style={{ width: `${row.share * 100}%` }} />}
        </li>
      ))}
    </ul>
  )
}

interface Props {
  messages: ChatMessage[]
  thinking: boolean
  onAsk: (question: string) => void
}

export function AssistantTab({ messages, thinking, onAsk }: Props) {
  const [draft, setDraft] = useState('')
  const lastRef = useRef<HTMLLIElement>(null)
  const empty = messages.length === 0

  // Amène la dernière question en haut pour lire la réponse depuis son début
  useEffect(() => {
    if (!empty) lastRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [messages.length, thinking, empty])

  const lastQuestion = messages.findLast((m) => m.role === 'user')?.id

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const question = draft.trim()
    if (!question || thinking) return
    onAsk(question)
    setDraft('')
  }

  return (
    <div className="flex flex-1 flex-col pb-20">
      {empty && (
        <div className="flex flex-1 flex-col justify-end pb-4">
          <h2 className="px-1 text-3xl leading-tight font-bold tracking-tight">Que voulez-vous savoir sur votre portefeuille ?</h2>
          <p className="mt-3 px-1 text-[15px] text-muted">Analyses calculées sur vos données réelles, sans IA pour l'instant et sans valeur de conseil.</p>
          <ul className="mt-6 flex flex-col gap-2.5">
            {QUICK_PROMPTS.map((prompt) => (
              <li key={prompt}>
                <button type="button" onClick={() => onAsk(prompt)} className="flex min-h-15 w-full items-center justify-between rounded-2xl bg-card px-4 text-left font-medium active:bg-raised">
                  {prompt}
                  <ChevronRight size={20} aria-hidden className="text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!empty && (
        <ul aria-live="polite" className="flex flex-col gap-4 pb-16">
          {messages.map((m) => (
            <li key={m.id} ref={m.id === lastQuestion ? lastRef : undefined} className={`scroll-mt-[calc(env(safe-area-inset-top)+12px)] ${m.role === 'user' ? 'self-end pl-12' : ''}`}>
              <div className={`fade-in flex flex-col gap-3 rounded-3xl px-4 py-3 ${m.role === 'user' ? 'bg-raised' : 'bg-card py-4'}`}>
                {m.role === 'user' ? <p className="break-words">{m.blocks[0].type === 'text' && m.blocks[0].text}</p> : m.blocks.map((b, i) => <Block key={i} block={b} />)}
              </div>
            </li>
          ))}
          {thinking && <li className="fade-in px-4 text-[15px] text-muted">Analyse de vos positions…</li>}
        </ul>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 bg-linear-to-t from-bg from-80% to-transparent pt-4 pb-[calc(env(safe-area-inset-bottom)+var(--dock)+16px)]">
        <div className="mx-auto max-w-[480px]">
          {!empty && (
            <div className="no-scrollbar mb-2.5 flex gap-2 overflow-x-auto px-4">
              {QUICK_PROMPTS.map((prompt) => (
                <button key={prompt} type="button" disabled={thinking} onClick={() => onAsk(prompt)} className="min-h-11 shrink-0 rounded-full bg-pop px-4 text-sm font-medium ring-1 ring-line disabled:opacity-50">
                  {prompt}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={submit} className="px-4">
            <div className="relative">
              <input
                id="assistant-question"
                aria-label="Votre question"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                autoComplete="off"
                enterKeyHint="send"
                placeholder="Posez une question…"
                className="h-13 w-full rounded-full bg-card pr-14 pl-5 text-base ring-1 ring-line placeholder:text-muted"
              />
              <button type="submit" disabled={!draft.trim() || thinking} aria-label="Envoyer" className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-primary text-on-primary disabled:bg-raised disabled:text-muted">
                <ArrowUp size={20} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
