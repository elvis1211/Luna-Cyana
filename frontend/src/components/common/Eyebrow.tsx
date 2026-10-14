import type { ReactNode } from 'react'

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="h-px w-6 bg-amber-300" />
      <span className="text-xs font-semibold uppercase tracking-wide text-amber-300">{children}</span>
    </div>
  )
}
