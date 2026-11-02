import type { ReactNode } from 'react'

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="nx-tag w-fit self-start">{children}</span>
}
