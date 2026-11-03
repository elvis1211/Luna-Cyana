import { useState } from 'react'
import { useCountdown } from '../../hooks/useCountdown'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { autoBidService } from '../../services/autoBidService'
import { bidService } from '../../services/bidService'
import { formatOpenDate } from '../../utils/auctionTime'
import { formatUsd, pad2 } from '../../utils/format'
import { HIGH_BID_CONFIRM_STATUS, needsHighBidConfirm } from '../../utils/highBid'
import { HighAmountConfirm } from '../bid/HighAmountConfirm'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'
import type { AuctionDetail } from '../../types/auction'
import type { AutoBidDetail } from '../../types/autoBid'
import type { AuctionBidsResponse, NextMinimumBid } from '../../types/bid'
import type { DepositRequirement } from '../../types/deposit'

/** Dữ liệu "sống" của phòng đấu giá — nhận qua SSE và làm mới sau mỗi thao tác */
export interface LotLiveData {
  bids: AuctionBidsResponse | null
  next: NextMinimumBid | null
  deposit: DepositRequirement | null
  autoBid: AutoBidDetail | null
}

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
/** "1,250,000" -> 1250000; rỗng -> null */
const parseAmount = (text: string) => {
  const digits = text.replace(/\D/g, '')
  return digits ? Number(digits) : null
}

const goldBtn =
  'nx-gold flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-(--nx-secondary) text-sm font-semibold text-(--nx-on-primary) transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100'

/**
 * Cột đấu giá của phòng: giá cao nhất hiện tại, ô nhập giá (POST /bids/place-bid)
 * và công tắc auto bid (PUT / DELETE /auto-bids/{auction_id}).
 */
export function LotBiddingPanel({
  auction,
  live,
  onChanged,
}: {
  auction: AuctionDetail
  live: LotLiveData
  onChanged: () => Promise<void>
}) {
  const countdown = useCountdown(auction.status === 'ACTIVE' ? auction.end_time : undefined)
  const isOpen = auction.status === 'ACTIVE' && !!countdown && !countdown.done && !!live.next
  const isClosed = auction.status === 'ENDED' || auction.status === 'CANCELLED' || (auction.status === 'ACTIVE' && !!countdown?.done)

  const leader = live.bids?.data[0]
  const iLead = leader?.status === 'LEADING' && leader.is_mine
  const outbid = !iLead && !!live.bids?.data.some((b) => b.is_mine)
  const price = auction.status === 'SCHEDULED' ? auction.starting_price : (live.next?.current_price ?? auction.current_price)

  return (
    <aside aria-label="Bidding" className="flex flex-col gap-5 rounded-xl border border-(--nx-primary)/40 bg-[#0e172a] p-5 lg:sticky lg:top-24">
      {/* ── Giá cao nhất ── */}
      <div>
        <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.06em] text-(--nx-text-muted)">
          <span>{isClosed ? 'Final price' : auction.status === 'SCHEDULED' ? 'Starting price' : 'Current highest bid'}</span>
          <span className="flex items-center gap-1.5 tabular-nums text-(--nx-secondary)">
            <Icon name="schedule" className="text-sm!" />
            {isOpen && countdown
              ? `${pad2(countdown.h)}:${pad2(countdown.m)}:${pad2(countdown.s)}`
              : auction.status === 'SCHEDULED'
                ? `Opens ${formatOpenDate(auction.start_time)}`
                : auction.status === 'CANCELLED'
                  ? 'Cancelled'
                  : 'Ended'}
          </span>
        </div>
        <div className="mt-2 font-display text-[40px] leading-none text-(--nx-secondary) tabular-nums">{formatUsd(price)}</div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {live.bids && <span className="text-(--nx-text-subtle)">{live.bids.total_bids} bids</span>}
          {iLead && (
            <span className="flex items-center gap-1 rounded-full bg-emerald-400/10 px-2.5 py-1 font-medium text-emerald-400">
              <Icon name="check_circle" className="text-sm!" /> {isClosed ? 'You won this auction' : 'You are the highest bidder'}
            </span>
          )}
          {outbid && !isClosed && (
            <span className="flex items-center gap-1 rounded-full bg-(--nx-error)/10 px-2.5 py-1 font-medium text-(--nx-error)">
              <Icon name="error" className="text-sm!" /> You have been outbid
            </span>
          )}
        </div>
        {isOpen && live.next && (
          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-(--nx-text-muted)">Minimum increment</span>
              <b className="tabular-nums text-(--nx-text)">+{formatUsd(live.next.bid_increment)}</b>
            </div>
            <p className="mt-1 text-xs leading-5 text-(--nx-text-subtle)">Calculated automatically as 5% of the current highest bid, rounded.</p>
          </div>
        )}
      </div>

      {isOpen && live.next ? (
        <>
          <BidForm auctionId={auction.auction_id} next={live.next} leading={iLead} onChanged={onChanged} />
          <AutoBidToggle auctionId={auction.auction_id} autoBid={live.autoBid} next={live.next} onChanged={onChanged} />
        </>
      ) : (
        <p className="rounded-lg bg-[#111a2e] p-4 text-sm leading-6 text-(--nx-text-muted)">
          {auction.status === 'SCHEDULED'
            ? `Bidding opens ${formatOpenDate(auction.start_time)}.`
            : auction.status === 'CANCELLED'
              ? 'This auction was cancelled. Your deposit is refunded to your wallet.'
              : 'This auction has ended.'}
        </p>
      )}

      {live.deposit?.is_registered && (
        <p className="flex items-center gap-1.5 border-t border-white/10 pt-4 text-xs text-(--nx-text-subtle)">
          <Icon name="verified_user" className="text-sm! text-(--nx-secondary)" />
          Deposit held: <b className="text-(--nx-text)">{formatUsd(live.deposit.required_amount)}</b>
        </p>
      )}
    </aside>
  )
}

/** Ô nhập số tiền đấu giá + nút đặt giá */
function BidForm({
  auctionId,
  next,
  leading,
  onChanged,
}: {
  auctionId: string
  next: NextMinimumBid
  leading: boolean
  onChanged: () => Promise<void>
}) {
  const min = next.next_minimum_bid
  // null = chưa nhập gì: ô nhập đi theo mức tối thiểu. Đã nhập thì giữ nguyên số đó khi giá đổi, chỉ báo đỏ nếu đã thấp hơn mức tối thiểu.
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? plain.format(min)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Thông báo và hộp xác nhận gắn với mức giá lúc tạo: giá đổi thì không còn đúng nên tự ẩn
  const [notice, setNotice] = useState<{ text: string; price: number } | null>(null)
  const [confirmAtPrice, setConfirmAtPrice] = useState<number | null>(null)
  const confirming = confirmAtPrice === next.current_price
  // Giữ nguyên key khi bấm lại sau lỗi mạng -> BE không tạo bid trùng; đổi số tiền thì là lần đặt mới
  const [key, setKey] = useState(newKey)

  const amount = parseAmount(text)
  const tooLow = amount === null || amount < min

  const submit = async (confirmed = false) => {
    if (tooLow || leading || busy) return
    if (!confirmed && needsHighBidConfirm(amount, next.current_price)) {
      setConfirmAtPrice(next.current_price)
      return
    }
    setBusy(true)
    setError('')
    setNotice(null)
    try {
      const res = await bidService.placeBid(
        { auction_id: auctionId, bid_amount: amount, confirm_binding: true, confirm_high_amount: confirmed || undefined },
        key,
      )
      setConfirmAtPrice(null)
      setDraft(null)
      setKey(newKey())
      setNotice({
        text: res.is_leading
          ? `Bid of ${formatUsd(res.bid_amount)} placed. You are the highest bidder.`
          : `Bid placed, but another bidder's auto bid is higher (${formatUsd(res.current_price)}).`,
        price: res.current_price,
      })
      await onChanged()
    } catch (err) {
      setConfirmAtPrice(null)
      // Giá trên màn hình đã cũ nên chưa hỏi xác nhận -> hỏi ngay bây giờ
      if (err instanceof ApiError && err.status === HIGH_BID_CONFIRM_STATUS) {
        setConfirmAtPrice(next.current_price)
        return
      }
      setError(getErrorMessage(err))
      // Giá đã đổi / phiên đã đóng -> lấy lại dữ liệu mới, lần sau dùng key mới
      if (err instanceof ApiError && (err.status === 409 || err.status === 410)) {
        setKey(newKey())
        await onChanged()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      aria-label="Place a bid"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <label htmlFor="bid-amount" className="text-sm font-medium text-(--nx-text)">
        Your bid
      </label>
      <div className={`flex h-12 items-center gap-2 rounded-lg border bg-[#0a1120] px-3 ${amount !== null && tooLow ? 'border-(--nx-error)/70' : 'border-white/15 focus-within:border-(--nx-primary)/70'}`}>
        <span className="text-lg text-(--nx-text-subtle)">₫</span>
        <input
          id="bid-amount"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            const n = parseAmount(e.target.value)
            setDraft(n === null ? '' : plain.format(n))
            setConfirmAtPrice(null)
            setKey(newKey())
          }}
          className="min-w-0 flex-1 bg-transparent text-xl text-(--nx-text) tabular-nums outline-none"
        />
      </div>
      <p className={`text-xs ${amount !== null && tooLow ? 'text-(--nx-error)' : 'text-(--nx-text-subtle)'}`}>
        Minimum bid: {formatUsd(min)}
      </p>
      {confirming && amount !== null ? (
        <HighAmountConfirm
          amount={amount}
          currentPrice={next.current_price}
          busy={busy}
          onConfirm={() => void submit(true)}
          onCancel={() => setConfirmAtPrice(null)}
        />
      ) : (
        <button type="submit" className={goldBtn} disabled={tooLow || leading || busy}>
          {busy ? (
            <Icon name="progress_activity" className="animate-spin text-lg!" />
          ) : leading ? (
            'You are the highest bidder'
          ) : (
            <>
              <Icon name="gavel" className="text-lg!" /> Place bid
            </>
          )}
        </button>
      )}
      {notice?.price === next.current_price && <Alert kind="success">{notice.text}</Alert>}
      {error && <Alert>{error}</Alert>}
    </form>
  )
}

/**
 * Công tắc auto bid. Trạng thái THẬT (đã lưu) nằm ở server: PUT /auto-bids/{auction_id} (bật / sửa), DELETE (tắt).
 * Bật công tắc chỉ mở form; chưa bấm "Enable Auto-Bid" thì auto bid CHƯA chạy (trang History cũng hiện Inactive).
 * Đã bật rồi thì sang History chỉ việc sửa số — hai trang dùng chung một bản ghi auto-bid.
 */
function AutoBidToggle({
  auctionId,
  autoBid,
  next,
  onChanged,
}: {
  auctionId: string
  autoBid: AutoBidDetail | null
  next: NextMinimumBid
  onChanged: () => Promise<void>
}) {
  const enabled = autoBid?.status === 'ACTIVE' || autoBid?.status === 'LIMIT_EXCEEDED'
  const limited = autoBid?.status === 'LIMIT_EXCEEDED'
  const minMax = next.next_minimum_bid
  const minInc = next.bid_increment
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)

  const max = parseAmount(text)
  const invalid = max === null || max < minMax

  const openEditor = () => {
    // Đã bật: điền đúng số đã lưu. Chưa bật: điền sẵn gợi ý để bấm Enable là chạy luôn (giống trang History).
    const current = autoBid && enabled && autoBid.max_bid_amount >= minMax ? autoBid.max_bid_amount : minMax + 5 * minInc
    setText(plain.format(current))
    setError('')
    setEditing(true)
  }

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await action()
      await onChanged()
      setEditing(false)
    } catch (err) {
      // Giá trên màn hình đã cũ nên chưa hỏi xác nhận -> hỏi ngay bây giờ
      if (err instanceof ApiError && err.status === HIGH_BID_CONFIRM_STATUS) setConfirming(true)
      else setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const save = (confirmed = false) => {
    if (invalid || max === null) return
    if (!confirmed && needsHighBidConfirm(max, next.current_price)) {
      setConfirming(true)
      return
    }
    setConfirming(false)
    void run(() => autoBidService.upsert(auctionId, { max_bid_amount: max, confirm_high_amount: confirmed || undefined }))
  }

  const toggle = () => {
    if (busy) return
    if (editing && !enabled) setEditing(false)
    else if (enabled) void run(() => autoBidService.deactivate(auctionId))
    else openEditor()
  }

  const checked = enabled || editing

  return (
    <section aria-label="Auto bid" className="flex flex-col gap-3 rounded-lg border border-white/10 bg-[#111a2e] p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id="auto-bid-label" className="text-sm font-medium text-(--nx-text)">
            Auto bid
          </h3>
          <p className="mt-0.5 text-xs text-(--nx-text-subtle)">Set a maximum and we bid for you.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby="auto-bid-label"
          onClick={toggle}
          disabled={busy}
          className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? 'bg-(--nx-secondary)' : 'bg-white/15'}`}
        >
          <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </div>

      {editing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          {!enabled && <p className="text-xs text-(--nx-secondary)">Not active yet. Press Enable Auto-Bid to start.</p>}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="auto-bid-max" className="text-xs text-(--nx-text-muted)">
              Maximum amount
            </label>
            <div className={`flex h-11 items-center gap-2 rounded-lg border bg-[#0a1120] px-3 ${max !== null && invalid ? 'border-(--nx-error)/70' : 'border-white/15 focus-within:border-(--nx-primary)/70'}`}>
              <span className="text-(--nx-text-subtle)">₫</span>
              <input
                id="auto-bid-max"
                inputMode="numeric"
                autoComplete="off"
                value={text}
                onChange={(e) => {
                  const n = parseAmount(e.target.value)
                  setText(n === null ? '' : plain.format(n))
                  setConfirming(false)
                }}
                className="min-w-0 flex-1 bg-transparent text-base text-(--nx-text) tabular-nums outline-none"
              />
            </div>
          </div>
          <p className={`text-xs ${invalid && max !== null ? 'text-(--nx-error)' : 'text-(--nx-text-subtle)'}`}>
            {max !== null && invalid
              ? `Maximum must be at least ${formatUsd(minMax)}.`
              : 'Each time you are outbid, we raise your bid by the minimum increment, up to this amount.'}
          </p>
          {confirming && max !== null ? (
            <HighAmountConfirm
              amount={max}
              currentPrice={next.current_price}
              busy={busy}
              onConfirm={() => save(true)}
              onCancel={() => setConfirming(false)}
            />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setEditing(false)} disabled={busy} className="h-10 rounded-lg border border-white/20 text-sm text-white transition hover:bg-white/5 disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={busy || invalid} className={`${goldBtn} h-10!`}>
                {busy ? <Icon name="progress_activity" className="animate-spin text-base!" /> : enabled ? 'Save Auto-Bid' : 'Enable Auto-Bid'}
              </button>
            </div>
          )}
        </form>
      ) : enabled && autoBid ? (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className={limited ? 'text-(--nx-error)' : 'text-(--nx-text-muted)'}>
            {limited ? 'Your maximum was exceeded: ' : 'Bidding up to '}
            <b className="tabular-nums text-(--nx-text)">{formatUsd(autoBid.max_bid_amount)}</b>
          </span>
          <button type="button" onClick={openEditor} className="shrink-0 text-xs text-(--nx-secondary) underline underline-offset-2 hover:text-white">
            {limited ? 'Raise' : 'Change'}
          </button>
        </div>
      ) : null}

      {error && <Alert>{error}</Alert>}
    </section>
  )
}
