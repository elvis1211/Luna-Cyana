import type { ReactNode } from 'react'

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'success'; children: ReactNode }) {
  const tone =
    kind === 'error'
      ? 'border-red-300/30 bg-red-300/10 text-red-300'
      : 'border-amber-300/30 bg-amber-300/10 text-amber-300'
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xs border px-4 py-3 text-xs ${tone}`}>
      {children}
    </div>
  )
}
