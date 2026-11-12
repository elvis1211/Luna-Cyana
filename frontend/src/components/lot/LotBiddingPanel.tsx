import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCountdown } from '../../hooks/useCountdown'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { bidService } from '../../services/bidService'
import { formatOpenDate } from '../../utils/auctionTime'
import { BUY_NOW_CONFIRM_REQUIRED } from '../../utils/bidIncrement'
import { formatDong, formatUsd, formatViDateTime, pad2 } from '../../utils/format'
import { HIGH_BID_CONFIRM_STATUS, needsHighBidConfirm } from '../../utils/highBid'
import { HighAmountConfirm } from '../bid/HighAmountConfirm'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'
import { BuyNowDialog } from './BuyNowDialog'
import type { AuctionDetail } from '../../types/auction'
import type { AuctionBidsResponse, BuyNowResponse, NextMinimumBid } from '../../types/bid'
import type { DepositRequirement } from '../../types/deposit'

/** Dữ liệu "sống" của phòng đấu giá — nhận qua SSE và làm mới sau mỗi thao tác */
export interface LotLiveData {
  bids: AuctionBidsResponse | null
  next: NextMinimumBid | null
  deposit: DepositRequirement | null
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
 * và Mua ngay (POST /auctions/{id}/buy-now). MVP chỉ có Manual Bid (BR-AUC-01), không có Auto bid.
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
  const [buyNowOpen, setBuyNowOpen] = useState(false)
  const [bought, setBought] = useState<BuyNowResponse | null>(null)
  const buyNowPrice = auction.buy_now_price ?? null
  // Mua ngay chỉ còn ý nghĩa khi giá hiện tại chưa chạm giá Mua ngay (BR-BID-03)
  const canBuyNow = isOpen && buyNowPrice != null && price < buyNowPrice
  const depositReady = live.deposit?.is_registered ?? false

  return (
    <aside aria-label="Đặt giá" className="flex flex-col gap-5 rounded-xl border border-(--nx-primary)/40 bg-[#061b2a] p-5 lg:sticky lg:top-24">
      {/* ── Giá cao nhất ── */}
      <div>
        <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.06em] text-(--nx-text-muted)">
          <span>{isClosed ? 'Giá chốt' : auction.status === 'SCHEDULED' ? 'Giá khởi điểm' : 'Giá cao nhất hiện tại'}</span>
          <span className="flex items-center gap-1.5 tabular-nums text-(--nx-secondary)">
            <Icon name="schedule" className="text-sm!" />
            {isOpen && countdown
              ? `${pad2(countdown.h)}:${pad2(countdown.m)}:${pad2(countdown.s)}`
              : auction.status === 'SCHEDULED'
                ? `Mở ${formatOpenDate(auction.start_time)}`
                : auction.status === 'CANCELLED'
                  ? 'Đã huỷ'
                  : 'Đã kết thúc'}
          </span>
        </div>
        <div className="mt-2 font-display text-[40px] leading-none text-(--nx-secondary) tabular-nums">{formatUsd(price)}</div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {live.bids && <span className="text-(--nx-text-subtle)">{live.bids.total_bids} lượt đặt giá</span>}
          {iLead && (
            <span className="flex items-center gap-1 rounded-full bg-emerald-400/10 px-2.5 py-1 font-medium text-emerald-400">
              <Icon name="check_circle" className="text-sm!" /> {isClosed ? 'Bạn đã thắng phiên này' : 'Bạn đang trả giá cao nhất'}
            </span>
          )}
          {outbid && !isClosed && (
            <span className="flex items-center gap-1 rounded-full bg-(--nx-error)/10 px-2.5 py-1 font-medium text-(--nx-error)">
              <Icon name="error" className="text-sm!" /> Bạn đã bị trả giá cao hơn
            </span>
          )}
        </div>
        {isOpen && live.next && (
          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-(--nx-text-muted)">Bước giá tối thiểu</span>
              <b className="tabular-nums text-(--nx-text)">+{formatUsd(live.next.bid_increment)}</b>
            </div>
            <p className="mt-1 text-xs leading-5 text-(--nx-text-subtle)">Bằng 5% giá khởi điểm, làm tròn lên; cố định suốt phiên.</p>
          </div>
        )}
      </div>

      {bought && (
        <Alert kind="success">
          Bạn đã Mua ngay với giá {formatDong(bought.price)}. Hãy thanh toán phần còn lại {formatDong(bought.remaining_amount)} trước{' '}
          {formatViDateTime(bought.payment_due_at)} (24 giờ).{' '}
          <Link to={`/auction/${encodeURIComponent(auction.auction_id)}/pay`} className="font-bold underline underline-offset-2">
            Thanh toán ngay
          </Link>
        </Alert>
      )}

      {canBuyNow && buyNowPrice != null && (
        <section aria-label="Mua ngay" className="flex flex-col gap-3 rounded-lg border border-(--nx-primary)/30 bg-(--nx-primary)/[0.05] p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium text-(--nx-text)">Mua ngay</span>
            <b className="text-lg tabular-nums text-(--nx-secondary)">{formatDong(buyNowPrice)}</b>
          </div>
          <p className="text-xs leading-5 text-(--nx-text-subtle)">Kết thúc phiên ngay và thắng với giá này. Tiền cọc được cấn trừ.</p>
          {depositReady ? (
            <button type="button" onClick={() => setBuyNowOpen(true)} className={goldBtn}>
              <Icon name="bolt" className="text-lg!" /> Mua ngay
            </button>
          ) : (
            <p className="text-xs text-(--nx-error)">Bạn cần đặt cọc trước khi Mua ngay.</p>
          )}
        </section>
      )}

      {isOpen && live.next ? (
        <>
          <BidForm
            auctionId={auction.auction_id}
            next={live.next}
            leading={iLead}
            buyNowPrice={canBuyNow ? buyNowPrice : null}
            onBuyNow={() => setBuyNowOpen(true)}
            onChanged={onChanged}
          />
        </>
      ) : (
        <p className="rounded-lg bg-[#0a2537] p-4 text-sm leading-6 text-(--nx-text-muted)">
          {auction.status === 'SCHEDULED'
            ? `Mở đặt giá ${formatOpenDate(auction.start_time)}.`
            : auction.status === 'CANCELLED'
              ? 'Phiên đã bị huỷ. Tiền cọc được hoàn về ví của bạn.'
              : 'Phiên đấu giá đã kết thúc.'}
        </p>
      )}

      {isClosed && iLead && auction.status !== 'CANCELLED' && !bought && (
        <Link to={`/auction/${encodeURIComponent(auction.auction_id)}/pay`} className={goldBtn}>
          <Icon name="payments" className="text-lg!" /> Thanh toán phần còn lại
        </Link>
      )}

      {buyNowOpen && buyNowPrice != null && (
        <BuyNowDialog
          auctionId={auction.auction_id}
          price={buyNowPrice}
          deposit={live.deposit?.is_registered ? live.deposit.required_amount : 0}
          onCancel={() => {
            setBuyNowOpen(false)
            void onChanged()
          }}
          onDone={(result) => {
            setBuyNowOpen(false)
            setBought(result)
            void onChanged()
          }}
        />
      )}

      {live.deposit?.is_registered && (
        <p className="flex items-center gap-1.5 border-t border-white/10 pt-4 text-xs text-(--nx-text-subtle)">
          <Icon name="verified_user" className="text-sm! text-(--nx-secondary)" />
          Tiền cọc đang khoá: <b className="text-(--nx-text)">{formatUsd(live.deposit.required_amount)}</b>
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
  buyNowPrice,
  onBuyNow,
  onChanged,
}: {
  auctionId: string
  next: NextMinimumBid
  leading: boolean
  /** Có giá trị khi phiên còn Mua ngay: bid từ mức này trở lên chuyển sang xác nhận Mua ngay (BR-BID-03) */
  buyNowPrice: number | null
  onBuyNow: () => void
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
  const reachesBuyNow = buyNowPrice != null && amount !== null && amount >= buyNowPrice

  const submit = async (confirmed = false) => {
    if (tooLow || leading || busy) return
    if (reachesBuyNow) {
      onBuyNow()
      return
    }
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
          ? `Đã đặt giá ${formatUsd(res.bid_amount)}. Bạn đang trả giá cao nhất.`
          : `Đã đặt giá, nhưng người khác đã trả cao hơn (${formatUsd(res.current_price)}).`,
        price: res.current_price,
      })
      await onChanged()
    } catch (err) {
      setConfirmAtPrice(null)
      // Backend báo giá đã chạm Mua ngay -> chuyển sang xác nhận Mua ngay, không ghi bid thường
      if (err instanceof ApiError && err.code === BUY_NOW_CONFIRM_REQUIRED) {
        setKey(newKey())
        onBuyNow()
        return
      }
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
      aria-label="Đặt giá"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <label htmlFor="bid-amount" className="text-sm font-medium text-(--nx-text)">
        Giá bạn đặt
      </label>
      <div className={`flex h-12 items-center gap-2 rounded-lg border bg-[#061b2a] px-3 ${amount !== null && tooLow ? 'border-(--nx-error)/70' : 'border-white/15 focus-within:border-(--nx-primary)/70'}`}>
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
        Giá tối thiểu: {formatUsd(min)}
      </p>
      {reachesBuyNow && buyNowPrice != null && (
        <p className="text-xs text-(--nx-secondary)">Giá bạn nhập đạt giá Mua ngay {formatDong(buyNowPrice)}. Bấm Đặt giá để chuyển sang xác nhận Mua ngay.</p>
      )}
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
            'Bạn đang trả giá cao nhất'
          ) : (
            <>
              <Icon name="gavel" className="text-lg!" /> Đặt giá
            </>
          )}
        </button>
      )}
      {notice?.price === next.current_price && <Alert kind="success">{notice.text}</Alert>}
      {error && <Alert>{error}</Alert>}
    </form>
  )
}
