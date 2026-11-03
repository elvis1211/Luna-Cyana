import { formatUsd } from '../../utils/format'
import { HIGH_BID_RATIO } from '../../utils/highBid'

/** Hỏi lại khi số tiền quá 5 lần giá hiện tại, để tránh gõ nhầm */
export function HighAmountConfirm({
  amount,
  currentPrice,
  busy,
  onConfirm,
  onCancel,
}: {
  amount: number
  currentPrice: number
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div role="alertdialog" aria-label="Confirm high amount" className="flex flex-col gap-3 rounded-lg border border-amber-300/40 bg-amber-300/10 p-3">
      <p className="text-sm leading-5 text-amber-100">
        <b className="tabular-nums">{formatUsd(amount)}</b> is more than {HIGH_BID_RATIO} times the current price of{' '}
        <b className="tabular-nums">{formatUsd(currentPrice)}</b>. Is this amount correct?
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="h-10 rounded-lg border border-white/20 text-sm text-white transition hover:bg-white/5 disabled:opacity-50"
        >
          Change amount
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="h-10 rounded-lg bg-amber-300 text-sm font-semibold text-yellow-950 transition hover:bg-amber-200 disabled:opacity-50"
        >
          Yes, confirm
        </button>
      </div>
    </div>
  )
}
