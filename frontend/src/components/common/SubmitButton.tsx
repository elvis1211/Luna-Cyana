import type { ReactNode } from 'react'
import { btnPrimary } from '../../utils/styles'
import { Icon } from './Icon'

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={busy} className={btnPrimary}>
      {busy ? 'PLEASE WAIT…' : children}
      {!busy && <Icon name="arrow_forward" className="text-sm" />}
    </button>
  )
}
