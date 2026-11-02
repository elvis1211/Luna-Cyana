import { useEffect, useState } from 'react'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { depositService } from '../../services/depositService'
import { formatUsd } from '../../utils/format'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'
import type { AuctionStatus } from '../../types/auction'
import type { DepositRequirement, RegisterDepositResponse } from '../../types/deposit'

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

/** Thông tin lot cần cho popup đặt cọc */
export interface DepositLot {
  auction_id: string
  product_name: string
  starting_price: number
  current_price: number
  status: AuctionStatus
  end_time: string
}

const hasEnded = (lot: DepositLot) =>
  lot.status === 'ENDED' || lot.status === 'CANCELLED' || Date.parse(lot.end_time) <= Date.now()

/**
 * Popup đặt cọc trước khi vào phòng đấu giá.
 * GET /deposits/requirement khi mở (đã đặt cọc rồi -> gọi onDeposited ngay, không hiện popup);
 * xác nhận: POST /deposits/register -> màn "Đặt cọc thành công" -> bấm "Vào phòng đấu giá" mới gọi onDeposited.
 * Hủy / Esc / bấm nền -> onClose (trước khi cọc: không khóa tiền; sau khi cọc: tiền cọc vẫn được giữ).
 */
export function DepositModal({
  lot,
  onClose,
  onDeposited,
}: {
  lot: DepositLot
  onClose: () => void
  onDeposited: () => void
}) {
  const [req, setReq] = useState<DepositRequirement | null>(null)
  const [loadError, setLoadError] = useState('')
  const [ended, setEnded] = useState(() => hasEnded(lot))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  // Giữ nguyên key khi bấm lại sau lỗi mạng -> BE không khóa cọc 2 lần
  const [key] = useState(newKey)
  /** Kết quả đặt cọc thành công -> hiện màn xác nhận trước khi vào phòng */
  const [paid, setPaid] = useState<RegisterDepositResponse | null>(null)
  /** Buyer phải tick xác nhận mới được vào phòng */
  const [confirmed, setConfirmed] = useState(false)

  useEffect(() => {
    let alive = true
    depositService
      .requirement(lot.auction_id)
      .then((r) => {
        if (!alive) return
        if (r.is_registered) onDeposited()
        else setReq(r)
      })
      .catch((err: unknown) => alive && setLoadError(getErrorMessage(err)))
    return () => {
      alive = false
    }
  }, [lot.auction_id, onDeposited])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !submitting && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, submitting])

  const insufficient = !!req && !req.is_sufficient
  const canSubmit = !!req && !insufficient && !ended && !submitting

  const submit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    setError('')
    try {
      const res = await depositService.register(lot.auction_id, key)
      setPaid(res)
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        setReq((r) => (r ? { ...r, is_sufficient: false } : r))
      } else if (err instanceof ApiError && (err.status === 409 || err.status === 410)) {
        setEnded(true)
      } else {
        setError(getErrorMessage(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const close = () => !submitting && onClose()

  /** value: undefined = đang tải, null = không lấy được */
  const row = (label: string, value: number | null | undefined, tone = 'text-(--nx-text)') => (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <dt className="text-sm text-(--nx-text-muted)">{label}</dt>
      <dd className={`font-display text-lg tabular-nums ${tone}`}>
        {value === undefined ? (
          <span className="block h-6 w-24 animate-pulse rounded bg-white/5" />
        ) : value === null ? (
          '—'
        ) : (
          formatUsd(value)
        )}
      </dd>
    </div>
  )

  return (
    <div className="fixed inset-0 z-40 grid grid-cols-[minmax(0,1fr)] place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deposit-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="nx-font my-auto w-full max-w-[480px] rounded-2xl border border-white/10 bg-[#0a1120] p-6 shadow-2xl shadow-black/80 sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="deposit-title" className="font-display text-2xl text-white">
              {paid ? 'Deposit confirmed' : 'Confirm your deposit'}
            </h2>
            <p className="mt-1 truncate text-sm text-(--nx-text-subtle)" title={lot.product_name}>
              {lot.product_name}
            </p>
          </div>
          <button
            onClick={close}
            aria-label="Close"
            className="-mr-1.5 grid size-8 shrink-0 place-items-center rounded-full text-neutral-300 transition hover:bg-white/5 hover:text-white"
          >
            <Icon name="close" className="text-[22px]!" />
          </button>
        </div>

        {paid ? (
          <>
            {/* ── Xác nhận đã đặt cọc ── */}
            <div className="mt-5 flex flex-col items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-5 py-5 text-center">
              <Icon name="check_circle" className="text-4xl! text-emerald-400" />
              <p className="text-sm text-(--nx-text)">Your deposit has been paid. You can now bid in this auction.</p>
            </div>

            <dl className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0e172a]">
              {row('Deposit held', paid.required_amount, 'text-(--nx-primary)')}
              {row('Remaining wallet balance', paid.wallet.balance)}
            </dl>

            <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-5 text-(--nx-text-muted)">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 cursor-pointer accent-(--nx-secondary)"
              />
              <span>
                I confirm my deposit has been paid. It is held until the auction ends and refunded if I do not win.
              </span>
            </label>

            <button
              onClick={onDeposited}
              disabled={!confirmed}
              className="nx-gold mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-(--nx-secondary) text-sm font-semibold text-(--nx-on-primary) transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
            >
              <Icon name="gavel" className="text-lg!" /> Enter auction room
            </button>
          </>
        ) : (
          <>
            {/* Số tiền cọc là điểm nhấn chính của bước xác nhận */}
            <div className="mt-5 flex flex-col items-center gap-1 rounded-xl border border-(--nx-secondary)/30 bg-(--nx-secondary)/5 px-5 py-5 text-center">
              <span className="text-xs font-medium uppercase tracking-[0.14em] text-(--nx-text-subtle)">Required deposit</span>
              {req ? (
                <span className="font-display text-4xl tabular-nums text-(--nx-secondary)">{formatUsd(req.required_amount)}</span>
              ) : loadError ? (
                <span className="font-display text-4xl text-(--nx-text-subtle)">—</span>
              ) : (
                <span className="block h-10 w-36 animate-pulse rounded bg-white/5" />
              )}
              <p className="mt-1 max-w-[34ch] text-sm leading-5 text-(--nx-text-muted)">
                This amount will be taken from your wallet and held until the auction ends. It is refunded in full if you do not win.
              </p>
            </div>

            <dl className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0e172a]">
              {row('Starting price', lot.starting_price)}
              {row('Current highest bid', lot.current_price)}
              {req && row('Wallet balance available', req.wallet_available_balance, insufficient ? 'text-red-300' : 'text-(--nx-text)')}
            </dl>

            <p className="mt-5 text-center text-base font-medium text-white">
              Do you want to pay this deposit and join the auction?
            </p>

            <div className="mt-4 flex flex-col gap-3 empty:hidden">
              {ended && <Alert>This auction has ended. Deposits are no longer accepted.</Alert>}
              {!ended && insufficient && req && (
                <Alert>
                  Insufficient wallet balance. You need {formatUsd(req.required_amount)} but only{' '}
                  {formatUsd(req.wallet_available_balance)} is available.
                </Alert>
              )}
              {loadError && <Alert>{loadError}</Alert>}
              {error && <Alert>{error}</Alert>}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                onClick={close}
                disabled={submitting}
                className="h-11 rounded-lg border border-white/25 text-sm font-medium text-white transition hover:bg-white/5 disabled:opacity-50"
              >
                No, Cancel
              </button>
              <button
                onClick={() => void submit()}
                disabled={!canSubmit}
                className="nx-gold flex h-11 items-center justify-center gap-2 rounded-lg bg-(--nx-secondary) text-sm font-semibold text-(--nx-on-primary) transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
              >
                {submitting ? <Icon name="progress_activity" className="animate-spin text-lg!" /> : 'Yes, Confirm'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
