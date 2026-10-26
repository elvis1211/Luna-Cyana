import { useEffect } from 'react'
import { Alert } from '../common/Alert'

/** Hộp xác nhận xoá một sản phẩm khỏi inventory — dùng ở My Inventory và Item Details. */
export function DeleteItemDialog({
  name,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  name: string
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  // Esc để đóng (trừ khi đang xoá)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-zinc-800/60 bg-stone-900 p-6 shadow-xl"
      >
        <h2 id="delete-title" className="text-lg font-semibold text-stone-100">
          Delete this item?
        </h2>
        <p className="mt-2 text-sm text-stone-400">
          <span className="font-semibold text-stone-200">{name}</span> will be removed from your
          inventory. This action cannot be undone.
        </p>
        {error && (
          <div className="mt-4">
            <Alert>{error}</Alert>
          </div>
        )}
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
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-xs bg-red-400 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-red-950 transition hover:bg-red-300 disabled:opacity-60"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  )
}
