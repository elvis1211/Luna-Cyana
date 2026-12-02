import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { bidService } from '../../../services/bidService'
import { money } from '../../guest/lunaFormat'
import { Icon } from '../../common/Icon'
import { btnPrimary } from '../buyerStyles'
import { BUY_NOW_CONFIRM_REQUIRED } from '../../../utils/bidIncrement'
import { HIGH_BID_CONFIRM_STATUS, needsHighBidConfirm } from '../../../utils/highBid'
import { formatOpenDate } from '../../../utils/auctionTime'
import { formatViDateTime } from '../../../utils/format'
import { BuyNowDialog, BuyNowSuggestDialog, HighAmountDialog } from './RoomDialogs'
import { AutoBidBox } from './AutoBidBox'
import { groupDigits, newKey, parseAmount, URGENT_MINUTES } from './roomUtils'
import type { AuctionDetail } from '../../../types/auction'
import type { AuctionBidsResponse, BuyNowResponse, NextMinimumBid } from '../../../types/bid'
import type { DepositRequirement } from '../../../types/deposit'
import { auctionAction } from '../../../utils/auctionOutcome'
import type { ViewerOrder } from '../../../utils/auctionOutcome'

/** Dữ liệu "sống" của phòng đấu giá — nhận qua SSE và làm mới sau mỗi thao tác */
export interface LotLiveData {
  viewer_order?: ViewerOrder | null
  bids: AuctionBidsResponse | null
  next: NextMinimumBid | null
  deposit: DepositRequirement | null
}

function StateTag({ tone, icon, dot, children }: { tone: 'cyan' | 'ok' | 'warn' | 'alert' | 'mute'; icon?: string; dot?: boolean; children: ReactNode }) {
  const cls = {
    cyan: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary',
    ok: 'border-luna-success/40 bg-luna-success/10 text-luna-success',
    warn: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary-soft',
    // Bị vượt giá: Blood Moon Coral theo DESIGN.md
    alert: 'border-luna-danger/50 bg-luna-danger-fill/70 text-luna-danger',
    mute: 'border-luna-line bg-luna-elevated text-luna-body',
  }[tone]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${cls}`}>
      {dot && <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" />}
      {icon && <Icon name={icon} className="text-sm" />}
      {children}
    </span>
  )
}

function Row({ label, value, tone }: { label: ReactNode; value: ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-luna-body">{label}</span>
      <span className={`luna-num font-semibold ${tone ?? 'text-luna-text'}`}>{value}</span>
    </div>
  )
}

/**
 * Bảng đặt giá (Trang_đấu_giá_buyer.html, 4 biến thể): chưa đặt cọc / đã khoá cọc / đang dẫn đầu / người bán.
 * Đặt giá: POST /bids/place-bid. Mua ngay: POST /auctions/{id}/buy-now. Đặt giá tự động: PUT/DELETE /auto-bids/{id} (AutoBidBox).
 */
export function BidPanel({
  auction,
  live,
  isSeller,
  minutesLeft,
  open,
  closed,
  onDeposit,
  onChanged,
}: {
  auction: AuctionDetail
  live: LotLiveData
  isSeller: boolean
  /** Số phút còn lại của phiên đang mở (null nếu không đếm) */
  minutesLeft: number | null
  open: boolean
  closed: boolean
  onDeposit: () => void
  onChanged: () => Promise<void>
}) {
  const [buyNowOpen, setBuyNowOpen] = useState(false)
  const [bought, setBought] = useState<BuyNowResponse | null>(null)

  const scheduled = auction.status === 'SCHEDULED'
  const leader = live.bids?.data[0]
  const iLead = leader?.status === 'LEADING' && leader.is_mine
  const outbid = !iLead && !!live.bids?.data.some((b) => b.is_mine)
  const price = scheduled ? auction.starting_price : (live.next?.current_price ?? auction.current_price)
  const [firstPrice] = useState(price)
  const increment = live.next?.bid_increment ?? auction.bid_increment
  const deposit = live.deposit
  // deposit null = backend không trả (vd. chưa xác định): không chặn, để backend tự kiểm tra khi đặt giá
  const deposited = deposit ? deposit.is_registered : true
  const buyNowPrice = auction.buy_now_price ?? null
  // Mua ngay chỉ còn ý nghĩa khi giá hiện tại chưa chạm giá Mua ngay
  const canBuyNow = open && buyNowPrice != null && price < buyNowPrice
  const urgent = open && minutesLeft != null && minutesLeft < URGENT_MINUTES
  const payHref = `/auction/${encodeURIComponent(auction.auction_id)}/pay`
  const standing = open && !isSeller ? (iLead ? 'lead' : outbid ? 'outbid' : null) : null
  useOutbidTabAlert(standing === 'outbid')

  const shell = (tag: ReactNode, body: ReactNode, border = 'border-luna-primary/30') => (
    <aside aria-label="Đặt giá" className={`flex flex-col gap-5 rounded-luna border bg-luna-elevated/60 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6 lg:sticky lg:top-24 ${border}`}>
      {/* Vùng đọc cho trình đọc màn hình: luôn có mặt để thay đổi được đọc lên */}
      <p aria-live="assertive" className="sr-only">
        {standing === 'outbid' ? `Bạn đã bị vượt giá. Giá hiện tại ${money(price)}.` : standing === 'lead' ? 'Bạn đang dẫn đầu.' : ''}
      </p>
      <p aria-live="polite" className="sr-only">{open ? `Giá hiện tại ${money(price)}` : ''}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">{tag}</div>
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">
          {closed ? (auction.status === 'CANCELLED' ? 'Giá trước khi huỷ' : 'Giá chốt') : scheduled ? 'Giá khởi điểm' : 'Giá hiện tại'}
        </p>
        <p key={price} className={`luna-num mt-1 origin-left text-4xl font-bold tracking-tight ${standing === 'outbid' ? 'text-luna-danger' : 'text-luna-primary'} ${price !== firstPrice ? 'nx-pop' : ''}`}>{money(price)}</p>
        {live.bids && <p className="luna-num mt-1 text-xs text-luna-body">{live.bids.total_bids} lượt đặt giá</p>}
      </div>
      {body}
    </aside>
  )

  // ── Người bán của phiên ──
  if (isSeller) {
    return shell(
      <StateTag tone="mute" icon="block">Người bán của phiên</StateTag>,
      <>
        <div className="flex items-start gap-3 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm text-luna-body">
          <Icon name="lock" className="shrink-0 text-xl" />
          Bạn là người bán của phiên này nên không thể đặt giá hoặc Mua ngay.
        </div>
        <button type="button" disabled className={`${btnPrimary} w-full !py-3`}><Icon name="lock_clock" className="text-base" />Đặt giá bị khoá</button>
      </>,
      'border-luna-line',
    )
  }

  // ── Phiên đã đóng ──
  if (closed) {
    const action = auctionAction(auction.auction_id, auction.status, !!iLead, live.viewer_order, !!auction.result_voided)
    const won = iLead && auction.status === 'ENDED' && action.kind !== 'VOIDED'
    return shell(
      won ? <StateTag tone="ok" icon="emoji_events">Bạn đã thắng phiên này</StateTag> : <StateTag tone="mute" icon="gavel">{auction.status === 'CANCELLED' ? 'Phiên đã huỷ' : 'Phiên đã kết thúc'}</StateTag>,
      <>
        {bought && <BoughtNote bought={bought} payHref={payHref} />}
        <p className="rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm leading-relaxed text-luna-body">
          {auction.status === 'CANCELLED'
            ? 'Phiên đã bị huỷ. Tiền cọc được hoàn về ví của bạn.'
            : auction.status === 'UNSOLD'
              ? 'Phiên không đạt giá bảo lưu, không có người thắng. Tiền cọc được hoàn về ví.'
            : action.kind === 'VOIDED'
              ? 'Sản phẩm không còn đủ điều kiện bán trên sàn nên kết quả phiên đã bị huỷ. Tiền cọc của bạn đã được hoàn 100% về ví, bạn không bị trừ điểm.'
            : action.kind === 'ORDER'
              ? (live.viewer_order?.payment_status === 'REFUNDED' ? 'Đơn hàng đã hoàn tiền. Xem chi tiết đơn hàng và giao dịch.' : 'Đơn hàng đã thanh toán. Bạn có thể xem tình trạng giao hàng trong Đơn đấu giá.')
            : won
              ? 'Hãy thanh toán phần còn lại trong 24 giờ để nhận hàng. Tiền cọc đã được cấn trừ.'
              : outbid
                ? 'Bạn không thắng phiên này. Tiền cọc được hoàn về ví.'
                : 'Phiên đã kết thúc và không còn nhận đặt giá.'}
        </p>
        {action.kind === 'ORDER' && <Link to={action.href!} className={btnPrimary}>Xem đơn hàng</Link>}
        {action.kind === 'PAY' && !bought && <Link to={payHref} className={`${btnPrimary} w-full !py-3`}><Icon name="payments" className="text-base" />Thanh toán phần còn lại</Link>}
        {!won && <Link to="/buyer/auctions" className={`${btnPrimary} w-full !py-3`}><Icon name="explore" className="text-base" />Xem phiên khác</Link>}
      </>,
      won ? 'border-luna-success/40' : 'border-luna-line',
    )
  }

  // ── Chưa đặt cọc ──
  if (!deposited && deposit) {
    return shell(
      <StateTag tone="warn" dot>Chưa đặt cọc</StateTag>,
      <>
        <div className="flex flex-col gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4">
          <Row label="Bước giá tối thiểu" value={`+${money(increment)}`} />
          <Row label="Tiền cọc yêu cầu" value={money(deposit.required_amount)} tone="text-luna-primary" />
          <p className="text-xs text-luna-body">Bằng 10% giá khởi điểm, hoàn lại nếu bạn không thắng.</p>
        </div>
        {buyNowPrice != null && !closed && (
          <p className="rounded-luna-sm border border-luna-primary/30 bg-luna-primary/5 p-3 text-xs leading-relaxed text-luna-body">
            Phiên có giá <b className="text-luna-text">Mua ngay {money(buyNowPrice)}</b>. Đặt cọc xong là bấm Mua ngay được để thắng phiên ngay.
          </p>
        )}
        <button type="button" onClick={onDeposit} className={`${btnPrimary} w-full !py-3 !text-sm`}>
          <Icon name="account_balance_wallet" className="text-lg" />Đặt cọc {money(deposit.required_amount)}
        </button>
        <p className="text-center text-xs leading-relaxed text-luna-body">
          {scheduled ? `Phiên mở ${formatOpenDate(auction.start_time)}. Bạn có thể đặt cọc trước.` : 'Bạn cần đặt cọc trước khi đặt giá hoặc Mua ngay.'}
        </p>
      </>,
      'border-luna-primary/40',
    )
  }

  // ── Đã cọc, phiên chưa mở ──
  if (scheduled || !open || !live.next) {
    return shell(
      <StateTag tone="ok" icon="check_circle">Cọc đã khoá {deposit ? money(deposit.required_amount) : ''}</StateTag>,
      <p className="rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm leading-relaxed text-luna-body">
        {scheduled ? `Phiên mở đặt giá ${formatOpenDate(auction.start_time)}. Hãy quay lại khi phiên bắt đầu.` : 'Đang chốt kết quả phiên…'}
      </p>,
    )
  }

  const buyNowBox = canBuyNow && buyNowPrice != null && (
    <div className="flex flex-col gap-2 rounded-luna-sm border border-luna-primary/30 bg-luna-primary/5 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-luna-body">Mua ngay: <strong className="luna-num text-luna-text">{money(buyNowPrice)}</strong></span>
        <button type="button" onClick={() => setBuyNowOpen(true)} className="rounded-full border border-luna-primary px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-luna-primary transition-colors hover:bg-luna-primary hover:text-luna-on-primary">Mua ngay</button>
      </div>
      <p className="text-xs leading-relaxed text-luna-body">Kết thúc phiên ngay và thắng với giá này.{deposit && <> Tiền cọc <span className="luna-num">{money(deposit.required_amount)}</span> được cấn trừ.</>}</p>
    </div>
  )

  const dialogs = buyNowOpen && buyNowPrice != null && (
    <BuyNowDialog
      auctionId={auction.auction_id}
      price={buyNowPrice}
      deposit={deposit?.is_registered ? deposit.required_amount : 0}
      onCancel={() => { setBuyNowOpen(false); void onChanged() }}
      onDone={(r) => { setBuyNowOpen(false); setBought(r); void onChanged() }}
    />
  )

  // ── Đang dẫn đầu ──
  if (iLead) {
    const myBid = leader?.bid_amount ?? price
    return shell(
      <StateTag tone="ok" icon="verified">Bạn đang dẫn đầu</StateTag>,
      <>
        {urgent && <UrgentNote />}
        <div className="flex flex-col gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4">
          <Row label="Lượt trả giá của bạn" value={money(myBid)} tone="text-luna-success" />
          <Row label="Bước giá cần vượt" value={`+${money(increment)}`} />
          <Row label="Giá tối thiểu người khác phải đặt" value={money(live.next.next_minimum_bid)} />
        </div>
        <p className="rounded-luna-sm bg-luna-success/5 p-3 text-xs leading-relaxed text-luna-success">
          Nếu không ai đặt giá cao hơn trước khi hết giờ, bạn sẽ thắng phiên này.
        </p>
        <AutoBidBox auctionId={auction.auction_id} next={live.next} buyNowPrice={buyNowPrice} onChanged={onChanged} />
        {buyNowBox}
        {dialogs}
        {deposit && <DepositLine amount={deposit.required_amount} />}
      </>,
      'border-luna-success/40',
    )
  }

  // ── Đã khoá cọc, có thể đặt giá ──
  return shell(
    <>
      <StateTag tone="ok" icon="check_circle">Cọc đã khoá {deposit ? money(deposit.required_amount) : ''}</StateTag>
      {outbid && <StateTag tone="alert" icon="error">Bạn đã bị vượt giá</StateTag>}
    </>,
    <>
      {urgent && <UrgentNote />}
      {bought && <BoughtNote bought={bought} payHref={payHref} />}
      <BidForm auctionId={auction.auction_id} next={live.next} buyNowPrice={canBuyNow ? buyNowPrice : null} onBuyNow={() => setBuyNowOpen(true)} onChanged={onChanged} />
      {buyNowBox}
      <AutoBidBox auctionId={auction.auction_id} next={live.next} buyNowPrice={buyNowPrice} onChanged={onChanged} />
      {dialogs}
    </>,
    outbid ? 'border-luna-danger/50' : undefined,
  )
}

/** Bị vượt giá khi buyer đang ở tab khác: thêm tiền tố vào tiêu đề tab, gỡ khi quay lại hoặc hết bị vượt */
function useOutbidTabAlert(active: boolean) {
  useEffect(() => {
    if (!active) return
    const base = document.title
    const prefix = '(!) Bị vượt giá · '
    const sync = () => { document.title = document.hidden ? prefix + base : base }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      document.title = base
    }
  }, [active])
}

function UrgentNote() {
  return (
    <div className="flex items-start gap-2 rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 p-3 text-xs leading-relaxed text-luna-primary-soft">
      <Icon name="warning" className="shrink-0 text-base text-luna-primary-soft" />
      <p><strong>Phiên đang trong {URGENT_MINUTES} phút cuối:</strong> lượt đặt giá mới có thể tự gia hạn phiên để chống bắn tỉa.</p>
    </div>
  )
}

function DepositLine({ amount }: { amount: number }) {
  return (
    <p className="flex items-center gap-1.5 border-t border-luna-line/60 pt-4 text-xs text-luna-body">
      <Icon name="verified_user" className="text-sm text-luna-primary" />Tiền cọc đang khoá: <b className="luna-num text-luna-text">{money(amount)}</b>
    </p>
  )
}

function BoughtNote({ bought, payHref }: { bought: BuyNowResponse; payHref: string }) {
  return (
    <div role="status" className="rounded-luna-sm border border-luna-success/40 bg-luna-success/10 p-4 text-sm leading-relaxed text-luna-success">
      Bạn đã Mua ngay với giá <strong className="luna-num">{money(bought.price)}</strong>. Thanh toán phần còn lại <strong className="luna-num">{money(bought.remaining_amount)}</strong>{bought.payment_due_at
        ? <> trước {formatViDateTime(bought.payment_due_at)}.</>
        : '. Người bán đang bổ sung số đo đóng gói; hạn thanh toán chỉ bắt đầu tính khi đủ thông tin, bạn sẽ nhận email báo.'}
      <Link to={payHref} className="mt-2 block font-bold text-luna-primary underline underline-offset-2">Thanh toán ngay →</Link>
    </div>
  )
}

/** Giá đặt cao hơn giá hiện tại quá số bước này thì phải bấm xác nhận lần hai */
const ARM_ABOVE_STEPS = 2
/** Thời gian chờ bấm lần hai */
const ARM_WINDOW_MS = 4000
/** Lần bấm thứ hai phải cách lần đầu ít nhất chừng này mới tính (chặn bấm đúp vô tình) */
const ARM_MIN_GAP_MS = 600

/** Ô nhập giá + nút chọn nhanh + nút đặt giá */
function BidForm({ auctionId, next, buyNowPrice, onBuyNow, onChanged }: { auctionId: string; next: NextMinimumBid; buyNowPrice: number | null; onBuyNow: () => void; onChanged: () => Promise<void> }) {
  const min = next.next_minimum_bid
  // null = chưa nhập: ô nhập đi theo mức tối thiểu. Đã nhập thì giữ số đó khi giá đổi, chỉ báo đỏ nếu thấp hơn mức tối thiểu
  const [draft, setDraft] = useState<number | null>(null)
  const amount = draft ?? min
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Thông báo và hộp xác nhận gắn với mức giá lúc tạo: giá đổi thì tự ẩn
  const [notice, setNotice] = useState<{ text: string; price: number } | null>(null)
  const [confirmAt, setConfirmAt] = useState<number | null>(null)
  const [suggest, setSuggest] = useState(false)
  // Giữ nguyên key khi bấm lại sau lỗi mạng → backend không tạo bid trùng; đổi số tiền là lần đặt mới
  const [key, setKey] = useState(newKey)

  const tooLow = amount < min
  const reachesBuyNow = buyNowPrice != null && amount >= buyNowPrice
  const steps = [1, 2, 5].map((n) => ({ n, value: next.current_price + n * next.bid_increment }))
  // Giá vượt quá 2 bước giá: bấm lần đầu chỉ "lên cò", phải bấm lần nữa trong vài giây mới gửi (chống bấm nhầm số lớn)
  const bigStep = amount > next.current_price + ARM_ABOVE_STEPS * next.bid_increment
  const [armed, setArmed] = useState<{ amount: number; at: number } | null>(null)
  const isArmed = armed?.amount === amount
  useEffect(() => {
    if (armed == null) return
    const t = window.setTimeout(() => setArmed(null), ARM_WINDOW_MS)
    return () => window.clearTimeout(t)
  }, [armed])

  const choose = (v: number | null) => { setDraft(v); setConfirmAt(null); setArmed(null); setKey(newKey()) }

  const submit = async (confirmed = false) => {
    if (tooLow || busy) return
    if (reachesBuyNow) return setSuggest(true)
    if (!confirmed && needsHighBidConfirm(amount, next.current_price)) return setConfirmAt(next.current_price)
    if (!confirmed && bigStep) {
      if (!isArmed) return setArmed({ amount, at: Date.now() })
      // Bấm đúp (lần hai đến quá nhanh) không được tính là xác nhận
      if (Date.now() - armed.at < ARM_MIN_GAP_MS) return
    }
    setArmed(null)
    setBusy(true)
    setError('')
    setNotice(null)
    try {
      const res = await bidService.placeBid({ auction_id: auctionId, bid_amount: amount, confirm_binding: true, confirm_high_amount: confirmed || undefined }, key)
      setConfirmAt(null)
      setDraft(null)
      setKey(newKey())
      setNotice({
        text: res.is_leading ? `Đã đặt giá ${money(res.bid_amount)}. Bạn đang dẫn đầu.` : `Đã đặt giá, nhưng người khác đã trả cao hơn (${money(res.current_price)}).`,
        price: res.current_price,
      })
      await onChanged()
    } catch (err) {
      setConfirmAt(null)
      // Backend báo giá đã chạm Mua ngay → đề xuất Mua ngay, không ghi bid thường
      if (err instanceof ApiError && err.code === BUY_NOW_CONFIRM_REQUIRED) { setKey(newKey()); setSuggest(true); return }
      // Giá trên màn hình đã cũ nên chưa hỏi xác nhận → hỏi ngay bây giờ
      if (err instanceof ApiError && err.status === HIGH_BID_CONFIRM_STATUS) { setConfirmAt(next.current_price); return }
      setError(getErrorMessage(err))
      // Giá đã đổi / phiên đã đóng → lấy lại dữ liệu mới, lần sau dùng key mới
      if (err instanceof ApiError && (err.status === 409 || err.status === 410)) { setKey(newKey()); await onChanged() }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form aria-label="Đặt giá" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="bid-amount" className="text-sm font-medium text-luna-text">Giá đặt tiếp theo</label>
        <span className="luna-num text-xs text-luna-body">Tối thiểu: <span className="font-semibold text-luna-primary">{money(min)}</span></span>
      </div>
      <div className={`flex items-center gap-2 rounded-luna-sm border bg-luna-input px-4 transition focus-within:ring-2 ${tooLow ? 'border-luna-danger/60 focus-within:ring-luna-danger/20' : 'border-luna-line focus-within:border-luna-primary focus-within:ring-luna-primary/20'}`}>
        <input
          id="bid-amount"
          inputMode="numeric"
          autoComplete="off"
          value={groupDigits(amount)}
          onChange={(e) => choose(parseAmount(e.target.value) ?? 0)}
          aria-invalid={tooLow}
          className="luna-num min-w-0 flex-1 bg-transparent py-3.5 text-2xl font-bold text-luna-input-ink outline-none"
        />
        <span className="text-lg font-semibold text-luna-input-ink/60">₫</span>
      </div>
      {tooLow && <p className="text-xs text-luna-danger">Giá đặt phải từ {money(min)} trở lên.</p>}
      <div className="grid grid-cols-3 gap-2">
        {steps.map((s) => (
          <button
            key={s.n}
            type="button"
            onClick={() => choose(s.value)}
            aria-pressed={amount === s.value}
            className={`luna-num rounded-luna-sm border px-1 py-2 text-[11px] font-semibold transition-colors ${amount === s.value ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:border-luna-primary/50 hover:text-luna-text'}`}
          >
            +{s.n} bước
            <span className="block text-[10px] font-normal opacity-80">{money(s.value)}</span>
          </button>
        ))}
      </div>
      {reachesBuyNow && buyNowPrice != null && <p className="text-xs text-luna-primary">Giá bạn nhập đạt giá Mua ngay {money(buyNowPrice)}.</p>}
      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-luna-body">
        <Icon name="gavel" className="mt-px shrink-0 text-sm text-luna-primary" />
        Lượt đặt giá có giá trị ràng buộc, gửi rồi không rút lại được.
      </p>
      <button type="submit" disabled={tooLow || busy} aria-describedby={isArmed ? 'bid-arm-hint' : undefined} className={`${btnPrimary} w-full !py-3.5 !text-sm`}>
        {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name={isArmed ? 'check_circle' : 'gavel'} className="text-lg" />}
        {isArmed ? `Xác nhận đặt ${money(amount)}` : `Đặt giá ${money(amount)}`}
      </button>
      {isArmed && (
        <p id="bid-arm-hint" role="status" className="text-center text-xs text-luna-primary-soft">
          Giá này cao hơn giá hiện tại <span className="luna-num">{Math.round((amount - next.current_price) / next.bid_increment)}</span> bước giá. Bấm lần nữa để xác nhận.
        </p>
      )}
      {notice?.price === next.current_price && <p role="status" className="rounded-luna-sm border border-luna-success/40 bg-luna-success/10 p-3 text-xs text-luna-success">{notice.text}</p>}
      {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">{error}</p>}

      {confirmAt === next.current_price && (
        <HighAmountDialog amount={amount} currentPrice={next.current_price} busy={busy} onConfirm={() => void submit(true)} onCancel={() => setConfirmAt(null)} />
      )}
      {suggest && buyNowPrice != null && (
        <BuyNowSuggestDialog amount={amount} buyNowPrice={buyNowPrice} onCancel={() => setSuggest(false)} onBuyNow={() => { setSuggest(false); onBuyNow() }} />
      )}
    </form>
  )
}
