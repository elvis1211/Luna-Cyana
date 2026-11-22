import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../../common/Icon'

export const MAX_REJECT_REASON = 500

/** Popup "Không đạt yêu cầu": bắt buộc nhập phản hồi để người bán biết cần sửa gì. */
export function RejectReviewDialog({
  busy,
  error,
  onCancel,
  onConfirm,
  title = 'Không đạt yêu cầu',
  description = 'Phản hồi này được gửi tới người bán để họ chỉnh sửa và gửi lại. Hồ sơ sẽ vào hàng đợi như một lượt gửi mới.',
  label = 'Phản hồi cho người bán',
  placeholder = 'Ví dụ: Ảnh chưa thể hiện rõ đáy bình và dấu triện; vui lòng bổ sung ảnh cận cảnh…',
  requiredMessage = 'Vui lòng nhập phản hồi cho người bán.',
  submitLabel = 'Gửi phản hồi',
  tone = 'danger',
}: {
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (reason: string) => void
  /** Các nội dung dưới đây cho phép dùng lại popup cho thao tác khác (vd. từ chối ký gửi, yêu cầu kiểm định) */
  title?: string
  description?: string
  label?: string
  placeholder?: string
  requiredMessage?: string
  submitLabel?: string
  tone?: 'danger' | 'primary'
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
      setReasonError(requiredMessage)
      return
    }
    setReasonError(null)
    onConfirm(reason.trim())
  }

  const shownError = reasonError ?? error
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="reject-title"
        aria-describedby="reject-desc"
        onSubmit={submit}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-luna-primary/10 bg-luna-surface p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="reject-title" className="text-xl font-bold text-luna-text">{title}</h2>
        <p id="reject-desc" className="mt-1.5 text-xs leading-5 text-luna-muted">
          {description}
        </p>

        <label htmlFor="reject-reason" className="mt-5 block text-xs font-bold text-luna-text">
          {label} <span className="text-luna-danger">*</span>
        </label>
        <textarea
          id="reject-reason"
          autoFocus
          rows={5}
          maxLength={MAX_REJECT_REASON}
          value={reason}
          aria-invalid={reasonError ? true : undefined}
          aria-describedby={shownError ? 'reject-error' : undefined}
          placeholder={placeholder}
          onChange={(e) => {
            setReason(e.target.value)
            if (reasonError && e.target.value.trim()) setReasonError(null)
          }}
          className={`mt-2 w-full resize-y rounded-lg border bg-luna-bg px-4 py-3 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:outline-none ${
            reasonError ? 'border-luna-danger focus:border-luna-danger' : 'border-luna-line focus:border-luna-primary'
          }`}
        />
        <div className="mt-2 flex items-start justify-between gap-3">
          {shownError ? (
            <p id="reject-error" role="alert" className="flex items-start gap-1.5 text-xs text-luna-danger">
              <Icon name="error" className="mt-px text-sm!" />
              {shownError}
            </p>
          ) : (
            <span />
          )}
          <span className="shrink-0 text-[0.6875rem] text-luna-muted">
            {reason.length}/{MAX_REJECT_REASON}
          </span>
        </div>

        <div className="mt-5 flex justify-end gap-3 border-t border-white/5 pt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-10 rounded-lg border border-luna-line bg-luna-card px-5 text-sm font-semibold text-luna-text transition hover:border-luna-primary/50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`min-h-10 rounded-lg px-5 text-sm font-bold transition disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-luna-danger text-luna-on-primary shadow-[0_6px_20px_rgb(255_108_108/0.25)] hover:bg-luna-danger/90'
                : 'bg-luna-primary text-luna-on-primary hover:bg-luna-primary-hover'
            }`}
          >
            {busy ? 'Đang gửi…' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
