import { useEffect, useRef } from 'react'

interface Props {
  text: string
  /** Remonte la notification au-dessus du champ de saisie de l'assistant */
  raised: boolean
  onUndo?: () => void
  onDone: () => void
}

export function Toast({ text, raised, onUndo, onDone }: Props) {
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const timer = window.setTimeout(() => done.current(), 6000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 mx-auto max-w-[480px] px-4"
      style={{ bottom: `calc(env(safe-area-inset-bottom) + ${raised ? 212 : 92}px)` }}
    >
      <div
        role="status"
        className="fade-in pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-ink pl-4 text-bg shadow-xl"
      >
        <span className="py-3 text-[15px] font-medium">{text}</span>
        {onUndo && (
          <button type="button" onClick={onUndo} className="min-h-12 shrink-0 px-4 text-[15px] font-bold underline underline-offset-4">
            Annuler
          </button>
        )}
      </div>
    </div>
  )
}
