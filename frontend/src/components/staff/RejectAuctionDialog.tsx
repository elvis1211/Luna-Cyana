import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Alert } from '../common/Alert'
import { inputCls, labelCls } from '../../utils/styles'

export const MAX_REJECT_REASON = 500

/** Hộp từ chối phiên: bắt buộc nhập lý do để seller biết cần sửa gì. */
export function RejectAuctionDialog({
  title,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!reason.trim()) {
      setReasonError('Enter a reason so the seller knows what to fix.')
      return
    }
    setReasonError(null)
    onConfirm(reason.trim())
  }

  const shownError = reasonError ?? error
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="reject-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-zinc-800/60 bg-stone-900 p-6 shadow-xl"
      >
        <h2 id="reject-title" className="text-lg font-semibold text-stone-100">Reject this auction?</h2>
        <p className="mt-2 text-sm text-stone-400">
          <span className="font-semibold text-stone-200">{title}</span> goes back to the seller with your reason.
        </p>
        <label htmlFor="reject-reason" className={`mt-4 block ${labelCls}`}>Reason</label>
        <textarea
          id="reject-reason"
          autoFocus
          rows={4}
          maxLength={MAX_REJECT_REASON}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className={`mt-2 ${inputCls} !pl-4`}
        />
        {shownError && <div className="mt-4"><Alert>{shownError}</Alert></div>}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xs border border-zinc-800/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-stone-300 transition hover:border-amber-300/60 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xs bg-red-400 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-red-950 transition hover:bg-red-300 disabled:opacity-60"
          >
            {busy ? 'Rejecting…' : 'Reject'}
          </button>
        </div>
      </form>
    </div>
  )
}
