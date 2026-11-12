import { useEffect, useState } from 'react'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { bidService } from '../../services/bidService'
import type { BuyNowResponse } from '../../types/bid'
import { formatDong } from '../../utils/format'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`

/**
 * Xác nhận Mua ngay (BR-BID-03): phiên đóng ngay tại giá Mua ngay, cọc được cấn trừ,
 * phần còn lại phải thanh toán trong 24 giờ (BR-AUC-03/04).
 */
export function BuyNowDialog({
  auctionId,
  price,
  deposit,
  onDone,
  onCancel,
}: {
  auctionId: string
  price: number
  deposit: number
  onDone: (result: BuyNowResponse) => void
  onCancel: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Giữ nguyên key khi thử lại sau lỗi mạng để backend không tạo giao dịch trùng
  const [key] = useState(newKey)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      onDone(await bidService.buyNow(auctionId, key))
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
      // Phiên đã đóng / giá đã đổi: đóng hộp thoại để trang tải lại trạng thái
      if (cause instanceof ApiError && (cause.status === 409 || cause.status === 410)) {
        window.setTimeout(onCancel, 2500)
      }
    }
  }

  const remaining = Math.max(0, price - deposit)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="buy-now-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-amber-300/20 bg-[#061b2a] p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="buy-now-title" className="text-xl font-bold text-stone-50">Mua ngay với giá {formatDong(price)}?</h2>
        <p className="mt-1.5 text-xs leading-5 text-stone-400">Phiên đấu giá kết thúc ngay và bạn là người thắng. Không ai có thể đặt giá tiếp.</p>

        <dl className="mt-5 flex flex-col gap-2 rounded-lg border border-white/5 bg-[#03111c] p-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-stone-400">Giá Mua ngay</dt>
            <dd className="font-bold text-stone-50 tabular-nums">{formatDong(price)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-stone-400">Tiền cọc đã khoá (cấn trừ)</dt>
            <dd className="text-stone-200 tabular-nums">−{formatDong(deposit)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-white/5 pt-2">
            <dt className="text-stone-200">Còn phải thanh toán</dt>
            <dd className="font-bold text-amber-300 tabular-nums">{formatDong(remaining)}</dd>
          </div>
        </dl>

        <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-stone-400">
          <Icon name="schedule" className="mt-0.5 text-sm! text-amber-300" />
          Bạn có 24 giờ để thanh toán phần còn lại. Quá hạn sẽ mất toàn bộ tiền cọc và bị trừ 20 điểm uy tín.
        </p>

        {error && <div className="mt-4"><Alert>{error}</Alert></div>}

        <div className="mt-6 flex justify-end gap-3 border-t border-white/5 pt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-10 rounded-lg border border-stone-700 bg-[#0a2537] px-5 text-sm font-semibold text-stone-100 transition hover:border-amber-300/50 disabled:opacity-50"
          >
            Huỷ
          </button>
          <button type="button" autoFocus onClick={() => void confirm()} disabled={busy} className="nx-gold inline-flex min-h-10 items-center px-5">
            {busy ? 'Đang xử lý…' : 'Xác nhận Mua ngay'}
          </button>
        </div>
      </div>
    </div>
  )
}
