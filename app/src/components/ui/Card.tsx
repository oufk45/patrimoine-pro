import type { ReactNode } from 'react'

export function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="surface p-5">
      {title && (
        <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
