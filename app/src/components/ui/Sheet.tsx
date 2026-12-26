import { X } from 'lucide-react'
import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from 'react'

interface Props {
  label: string
  onClose: () => void
  children: (close: () => void) => ReactNode
}

const CLOSE_MS = 200

/** Tiroir bas : se ferme par la croix, le fond, Échap ou en tirant la poignée vers le bas */
export function Sheet({ label, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const dragStart = useRef<number | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [])

  const close = useCallback(() => {
    const dialog = ref.current
    if (!dialog || dialog.dataset.closing !== undefined) return
    dialog.dataset.closing = ''
    window.setTimeout(onClose, CLOSE_MS)
  }, [onClose])

  const onMove = (e: PointerEvent) => {
    if (dragStart.current === null || !ref.current) return
    const offset = Math.max(0, e.clientY - dragStart.current)
    ref.current.style.transition = 'none'
    ref.current.style.transform = `translateY(${offset}px)`
  }
  const onRelease = (e: PointerEvent) => {
    if (dragStart.current === null || !ref.current) return
    const offset = e.clientY - dragStart.current
    dragStart.current = null
    ref.current.style.transition = ''
    if (offset > 90) close()
    else ref.current.style.transform = ''
  }

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className="px-5 pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <div
          className="-mx-5 flex h-8 touch-none cursor-grab items-center justify-center"
          onPointerDown={(e) => {
            dragStart.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={onMove}
          onPointerUp={onRelease}
          onPointerCancel={onRelease}
        >
          <span className="h-1.5 w-10 rounded-full bg-line" />
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Fermer"
          className="absolute top-5 right-4 grid size-11 place-items-center rounded-full bg-raised text-muted active:text-ink"
        >
          <X size={20} />
        </button>
        {children(close)}
      </div>
    </dialog>
  )
}
