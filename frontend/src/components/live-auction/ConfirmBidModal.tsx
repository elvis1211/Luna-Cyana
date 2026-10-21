import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { bidService } from '../../services/bidService'
import { depositService } from '../../services/depositService'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { formatUsd } from '../../utils/format'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import type { NextMinimumBid, PlaceBidResponse } from '../../types/bid'
import type { DepositRequirement } from '../../types/deposit'
import type { LiveAuctionItem } from '../../types/liveAuction'

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

/** "$412,000 USD" */
const usd = (n: number) => `${formatUsd(n)} USD`
const goldBtn =
  'flex h-11 items-center justify-center gap-2.5 rounded-lg bg-linear-to-r from-[#b8952c] via-(--nx-primary) to-(--nx-secondary) text-[13px] font-semibold uppercase tracking-[0.08em] text-(--nx-on-primary) shadow-[0_6px_20px_-6px_rgba(212,175,55,0.55)] transition hover:brightness-110'

interface Quote {
  next?: NextMinimumBid
  deposit?: DepositRequirement
  error?: string
}

/** Thông tin lot cần cho modal (thẻ Live Auctions hoặc trang chi tiết lot) */
export type BidLot = Pick<
  LiveAuctionItem,
  'auction_id' | 'product_id' | 'product_name' | 'image_url' | 'lot_number' | 'category_name' | 'starting_price'
>

/**
 * Modal "Confirm Your Bid" — đặt giá có ràng buộc pháp lý.
 * GET /bids/next-minimum + GET /deposits/requirement khi mở;
 * xác nhận: POST /deposits/register (nếu chưa khóa cọc) -> POST /bids/place-bid
 * với `bidAmount` (nếu có và không thấp hơn mức tối thiểu) hoặc next_minimum_bid.
 */
export function ConfirmBidModal({
  item,
  bidAmount,
  onClose,
  onPlaced,
}: {
  item: BidLot
  bidAmount?: number
  onClose: () => void
  onPlaced: (res: PlaceBidResponse) => void
}) {
  const [quote, setQuote] = useState<Quote>({})
  const [agreed, setAgreed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [placed, setPlaced] = useState<PlaceBidResponse | null>(null)
  // Giữ nguyên key khi bấm lại sau lỗi mạng -> BE không tạo bid/cọc trùng
  const [keys, setKeys] = useState(() => ({ bid: newKey(), deposit: newKey() }))

  const load = useCallback(() => {
    let alive = true
    Promise.all([bidService.nextMinimum(item.auction_id), depositService.requirement(item.auction_id)])
      .then(([next, deposit]) => alive && setQuote({ next, deposit }))
      .catch((err: unknown) => alive && setQuote({ error: getErrorMessage(err) }))
    return () => {
      alive = false
    }
  }, [item.auction_id])

  useEffect(load, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !submitting && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, submitting])

  const { next, deposit, error } = quote
  const insufficient = !!deposit && !deposit.is_sufficient
  const canSubmit = !!next && !!deposit && agreed && !insufficient && !submitting
  // Giá có thể đã tăng sau khi người dùng chọn mức -> không bao giờ gửi thấp hơn mức tối thiểu mới
  const amount = next ? Math.max(bidAmount ?? 0, next.next_minimum_bid) : undefined

  const submit = async () => {
    if (!canSubmit || !next || !deposit || amount === undefined) return
    setSubmitting(true)
    setSubmitError('')
    try {
      if (!deposit.is_registered) {
        await depositService.register(item.auction_id, keys.deposit)
        setQuote((q) => (q.deposit ? { ...q, deposit: { ...q.deposit, is_registered: true } } : q))
      }
      const res = await bidService.placeBid(
        { auction_id: item.auction_id, bid_amount: amount, confirm_binding: true },
        keys.bid,
      )
      setPlaced(res)
      onPlaced(res)
    } catch (err) {
      setSubmitError(getErrorMessage(err))
      // Giá đã bị vượt / trạng thái đổi -> lấy lại mức tối thiểu mới và dùng key mới cho lần đặt sau
      if (err instanceof ApiError && err.status === 409) {
        setKeys((k) => ({ ...k, bid: newKey() }))
        load()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const close = () => !submitting && onClose()
  const label = (text: string, dotCls: string, textCls = 'text-neutral-300') => (
    <span className={`flex items-center gap-2 text-sm ${textCls}`}>
      <span className={`size-1.5 shrink-0 rounded-full ${dotCls}`} />
      {text}
    </span>
  )
  const price = (value: number | undefined, cls: string) =>
    value === undefined ? (
      <span className="block h-7 w-36 animate-pulse rounded bg-white/5" />
    ) : (
      <span className={`font-display text-xl font-semibold! tabular-nums ${cls}`}>{usd(value)}</span>
    )
  const lotCard: ReactNode = (
    <div className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#171717] p-3.5">
      <div className="relative size-14 shrink-0 overflow-hidden rounded-md border border-white/10 bg-linear-to-br from-(--nx-surface-high) to-(--nx-neutral)">
        <ProductImage src={item.image_url} alt={item.product_name} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="truncate font-mono text-[11px] uppercase tracking-[0.08em] text-neutral-400">
          <b className="text-(--nx-primary)">Lot {item.lot_number.padStart(3, '0')}</b>
          <span className="mx-1.5">•</span>
          {item.category_name}
        </div>
        <div className="truncate font-display text-[15px] font-medium! text-white" title={item.product_name}>
          {item.product_name}
        </div>
        <div className="truncate font-mono text-[10px] text-neutral-500">
          Product_ID: <b className="text-neutral-300">#{item.product_id}</b>
          <span className="mx-1.5">•</span>
          Auction_ID: <b className="text-neutral-300">#{item.auction_id}</b>
        </div>
      </div>
    </div>
  )

  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-bid-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="relative my-auto w-full max-w-[576px] overflow-hidden rounded-2xl border border-white/10 bg-[#131313] shadow-2xl shadow-black/80"
      >
        {/* Viền vàng phía trên */}
        <div className="absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-transparent via-(--nx-primary) to-transparent" />

        <div className="flex flex-col px-6 pb-7 pt-8 sm:px-8">
          {/* ── Header ── */}
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 rounded-full border border-(--nx-primary)/60 bg-(--nx-primary)/10 px-2.5 py-[3px] text-[10px] font-semibold uppercase tracking-[0.1em] text-(--nx-primary)">
              <Icon name="verified_user" className="text-[13px]!" /> Binding legal commitment
            </span>
            <button
              onClick={close}
              aria-label="Close"
              className="-mr-1.5 grid size-8 shrink-0 place-items-center rounded-full text-neutral-300 transition hover:bg-white/5 hover:text-white"
            >
              <Icon name="close" className="text-[22px]!" />
            </button>
          </div>
          <h2 id="confirm-bid-title" className="mt-3 font-display text-[32px] font-semibold! leading-10 text-white">
            {placed ? 'Bid Placed' : 'Confirm Your Bid'}
          </h2>
          <p className="mt-1.5 text-sm leading-5 text-neutral-400">
            {placed
              ? 'Your order has been accepted by the Swiss high-frequency saleroom engine.'
              : 'Verify order parameters before transmission to the Swiss high-frequency saleroom engine.'}
          </p>

          <div className="mt-6">{lotCard}</div>

          {error && (
            <div className="mt-4">
              <Alert>
                {error}{' '}
                <button onClick={load} className="underline underline-offset-2">
                  Retry
                </button>
              </Alert>
            </div>
          )}

          {placed ? (
            /* ── Thành công ── */
            <div className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-5 py-6 text-center">
              <Icon name="check_circle" className="text-4xl! text-emerald-400" />
              <span className="font-display text-3xl font-semibold! tabular-nums text-(--nx-primary)">{usd(placed.bid_amount)}</span>
              <span className="text-sm text-neutral-300">
                {placed.is_leading ? 'You are now the highest bidder.' : 'Your bid was recorded.'} Next minimum bid:{' '}
                <b className="text-white">{formatUsd(placed.next_minimum_bid)}</b>
              </span>
              {placed.extended && (
                <span className="mt-1 flex items-center gap-1 rounded-full bg-(--nx-primary)/90 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.08em] text-(--nx-on-primary)">
                  <Icon name="timer" className="text-xs!" /> Lot extended +5m (anti-sniping)
                </span>
              )}
              <span className="font-mono text-[10px] text-neutral-500">Ref #{placed.bid_id}</span>
            </div>
          ) : (
            <>
              {/* ── Bảng giá ── */}
              <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-xl border border-white/10 bg-[#161616]">
                <div className="flex flex-col gap-4 px-4 py-6 sm:px-5">
                  {label('Starting Bid', 'bg-neutral-500')}
                  {price(item.starting_price, 'text-white')}
                </div>
                <div className="flex flex-col gap-4 border-l border-white/10 bg-[#111] px-4 py-6 sm:px-5">
                  {label('Current Highest Bid', 'bg-(--nx-primary)', 'font-medium text-(--nx-secondary)')}
                  {price(next?.current_price, 'text-(--nx-secondary) text-[22px]!')}
                </div>
                <div className="flex items-center border-t border-white/10 px-4 py-4 sm:px-5">
                  {label('Required Deposit', 'bg-amber-500')}
                </div>
                <div className="flex items-center border-l border-t border-white/10 bg-[#111] px-4 py-4 sm:px-5">
                  {price(deposit?.required_amount, 'text-emerald-400')}
                </div>
                {bidAmount !== undefined && (
                  <>
                    <div className="flex items-center border-t border-white/10 px-4 py-4 sm:px-5">
                      {label('Your Binding Bid', 'bg-(--nx-secondary)', 'font-medium text-white')}
                    </div>
                    <div className="flex items-center border-l border-t border-white/10 bg-[#111] px-4 py-4 sm:px-5">
                      {price(amount, 'text-(--nx-primary)')}
                    </div>
                  </>
                )}
              </div>

              {/* ── Cam kết ── */}
              <label className="mt-6 flex cursor-pointer items-start gap-3 text-[13px] leading-5 text-neutral-300">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  disabled={submitting}
                  className="peer sr-only"
                />
                <span className="mt-px grid size-[18px] shrink-0 place-items-center rounded border border-neutral-600 bg-transparent text-(--nx-on-primary) transition peer-checked:border-(--nx-secondary) peer-checked:bg-(--nx-secondary) peer-focus-visible:ring-2 peer-focus-visible:ring-(--nx-primary)/50">
                  {agreed && (
                    <svg viewBox="0 0 16 16" aria-hidden className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3.5 8.5l3 3 6-7" />
                    </svg>
                  )}
                </span>
                <span>
                  I understand that auction bids are legally binding and irrevocable under Swiss Federal Contract Code. Failure to
                  execute full settlement within 24 hours of hammer fall forfeits my vault escrow deposit and permanently reduces my
                  collector tier standing.
                </span>
              </label>

              {insufficient && deposit && (
                <div className="mt-4">
                  <Alert>
                    Insufficient wallet balance for the required deposit ({formatUsd(deposit.wallet_available_balance)} available).
                  </Alert>
                </div>
              )}
              {submitError && (
                <div className="mt-4">
                  <Alert>{submitError}</Alert>
                </div>
              )}
            </>
          )}

          {/* ── Hành động ── */}
          {placed ? (
            <button onClick={onClose} className={`mt-6 ${goldBtn}`}>
              Done
            </button>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_2fr]">
              <button
                onClick={close}
                disabled={submitting}
                className="order-2 h-11 rounded-lg border border-white/30 text-[13px] font-medium uppercase tracking-[0.08em] text-white transition hover:border-white/50 hover:bg-white/5 disabled:opacity-50 sm:order-1"
              >
                Cancel
              </button>
              <button
                onClick={() => void submit()}
                disabled={!canSubmit}
                className={`order-1 sm:order-2 ${goldBtn} disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:brightness-100`}
              >
                {submitting ? (
                  <>
                    <Icon name="progress_activity" className="animate-spin text-lg!" /> Transmitting…
                  </>
                ) : (
                  'Confirm & Place Binding Bid'
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
