import type { ReactNode } from 'react'

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'success'; children: ReactNode }) {
  const tone =
    kind === 'error'
      ? 'border-luna-danger/30 bg-luna-danger/10 text-luna-danger'
      : 'border-luna-primary/30 bg-luna-primary/10 text-luna-primary'
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xs border px-4 py-3 text-xs ${tone}`}>
      {children}
    </div>
  )
}
