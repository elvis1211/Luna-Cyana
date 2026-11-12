import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCountdown } from '../../hooks/useCountdown'
import { formatShortDate, formatUsd, pad2 } from '../../utils/format'
import type { BidStatus, MyBid } from '../../types/bid'

// ─── Cấu hình hiển thị theo trạng thái ───────────────────────────────────────

const STATUS_STYLE: Record<BidStatus, { label: string; cls: string }> = {
  WON: { label: 'WON', cls: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-400' },
  LEADING: { label: 'LEADING', cls: 'border-amber-300/40 bg-amber-300/10 text-amber-300' },
  OUTBID: { label: 'OUTBID', cls: 'border-red-400/40 bg-red-400/10 text-red-400' },
  LOST: { label: 'LOST', cls: 'border-stone-500/40 bg-stone-500/10 text-stone-400' },
  CANCELLED: { label: 'CANCELLED', cls: 'border-stone-500/40 bg-stone-500/10 text-stone-500' },
}

const THUMB_GRADIENTS = [
  'from-amber-200 to-amber-600',
  'from-sky-200 to-sky-600',
  'from-emerald-200 to-emerald-600',
  'from-rose-200 to-rose-600',
  'from-violet-200 to-violet-600',
]

const isLive = (s: BidStatus) => s === 'LEADING' || s === 'OUTBID'

function initials(name: string) {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w)) // bỏ năm "1971", "Ref."...
  return (words[0]?.[0] ?? '?') + (words[1]?.[0] ?? '')
}

function gradientFor(key: string) {
  let h = 0
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return THUMB_GRADIENTS[h % THUMB_GRADIENTS.length]
}

/** Dòng chú thích nhỏ dưới BID_AMOUNT */
function amountNote(b: MyBid): string {
  switch (b.status) {
    case 'LEADING':
      return `Khởi điểm: ${formatUsd(b.start_price)}`
    case 'OUTBID':
      return `Cao nhất: ${formatUsd(b.current_price)}`
    case 'WON':
      return `Giá chốt: ${formatUsd(b.hammer_price ?? b.my_bid_amount)}`
    case 'LOST':
      return `Giá chốt: ${formatUsd(b.hammer_price ?? b.current_price)}`
    case 'CANCELLED':
      return 'Phiên đã huỷ'
  }
}

// ─── Ô con ───────────────────────────────────────────────────────────────────

function Thumb({ bid }: { bid: MyBid }) {
  const [failed, setFailed] = useState(false)
  if (bid.image_url && !failed) {
    return (
      <img
        src={bid.image_url}
        alt=""
        onError={() => setFailed(true)}
        className="size-20 shrink-0 rounded-md object-cover sm:size-24"
      />
    )
  }
  return (
    <div
      aria-hidden
      className={`grid size-20 shrink-0 place-items-center rounded-md bg-linear-to-br font-display text-2xl font-medium uppercase text-neutral-900 sm:size-24 sm:text-3xl ${gradientFor(bid.product_id)}`}
    >
      {initials(bid.product_name)}
    </div>
  )
}

function Metric({
  label,
  children,
  note,
  className = '',
}: {
  label: string
  children: React.ReactNode
  note: string
  className?: string
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="font-mono text-xs uppercase tracking-wider text-stone-400">{label}</span>
      <div className="whitespace-nowrap text-base font-semibold tabular-nums">{children}</div>
      <span className="whitespace-nowrap text-xs text-stone-500">{note}</span>
    </div>
  )
}

// Mobile: ô thời gian chiếm cả hàng để đồng hồ không bị cắt
const END_SPAN = 'col-span-2 sm:col-span-1'

// Hết giờ mà server chưa chốt (scheduler chạy mỗi vài giây) → hỏi lại server cứ POLL_MS một lần, tối đa MAX_POLLS lần
const POLL_MS = 3000
const MAX_POLLS = 40

function EndTimeMetric({ bid, onExpired }: { bid: MyBid; onExpired?: () => void }) {
  const live = isLive(bid.status)
  const c = useCountdown(live ? bid.end_time : undefined)

  // Đồng hồ về 0 trong khi bid vẫn LEADING/OUTBID = đang chờ server chốt kết quả.
  const expired = live && !!c?.done
  const onExpiredRef = useRef(onExpired)
  useEffect(() => {
    onExpiredRef.current = onExpired
  }, [onExpired])

  useEffect(() => {
    if (!expired) return
    let tries = 0
    const poll = () => {
      if (++tries > MAX_POLLS) return clearInterval(id)
      onExpiredRef.current?.() // trang tải lại danh sách → bid nhận status WON/LOST mới (hoặc end_time mới nếu được gia hạn)
    }
    const id = setInterval(poll, POLL_MS)
    poll()
    return () => clearInterval(id) // status đổi / end_time bị gia hạn / rời trang → expired=false → dừng hỏi
  }, [expired])

  if (live && c && !c.done) {
    return (
      <Metric label="KẾT THÚC (CÒN LẠI)" note={`Auto-extend: ${bid.extended_bidding ? 'ON' : 'OFF'}`} className={END_SPAN}>
        <span className="inline-flex items-center gap-2 text-emerald-400">
          <span className="size-2 animate-pulse rounded-full bg-stone-100" />
          {pad2(c.h)}h {pad2(c.m)}m {pad2(c.s)}s
        </span>
      </Metric>
    )
  }
  return (
    <Metric
      label="KẾT THÚC"
      note={bid.status === 'CANCELLED' ? 'Cancelled' : live ? 'Finalizing…' : 'Closed'}
      className={END_SPAN}
    >
      <span className="text-stone-300">{live ? 'Ending…' : formatShortDate(bid.end_time)}</span>
    </Metric>
  )
}

// ─── Panel hành động ─────────────────────────────────────────────────────────

function LivePanel({ bid }: { bid: MyBid }) {
  return (
    <div className="grid place-items-center rounded-lg border border-zinc-800/60 bg-stone-900/60 p-5">
      <Link
        to={`/auction/${bid.auction_id}`}
        className="nx-gold w-full py-2.5 text-center"
      >
        {bid.status === 'OUTBID' ? 'Vào phòng để đặt giá lại' : 'Vào phòng đấu giá'}
      </Link>
    </div>
  )
}

/** Panel cho bid đã kết thúc */
function ArchivePanel({ bid }: { bid: MyBid }) {
  return (
    <div className="grid place-items-center gap-2 rounded-lg border border-zinc-800/60 bg-stone-900/60 p-5">
      {bid.status === 'WON' && (
        <Link to={`/auction/${bid.auction_id}/pay`} className="nx-gold w-full py-2.5 text-center">
          Thanh toán
        </Link>
      )}
      <Link
        to={`/auction/${bid.auction_id}`}
        className="w-full rounded-sm bg-zinc-800 py-2.5 text-center text-xs font-semibold text-stone-200 transition hover:bg-zinc-700"
      >
        Xem lại phiên
      </Link>
    </div>
  )
}

// ─── Row ─────────────────────────────────────────────────────────────────────

export function BidRow({ bid, onChanged }: { bid: MyBid; onChanged?: () => void }) {
  const st = STATUS_STYLE[bid.status]
  const live = isLive(bid.status)
  const amount = bid.status === 'WON' && bid.hammer_price ? bid.hammer_price : bid.my_bid_amount

  return (
    <article className="grid items-center gap-6 rounded-xl border border-zinc-800/60 bg-stone-950 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-8">
      <div className="flex min-w-0 flex-col gap-5">
        {/* Ảnh + thông tin */}
        <div className="flex min-w-0 items-start gap-4 sm:gap-5">
          <Thumb bid={bid} />
          <div className="flex min-w-0 flex-col items-start gap-2.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs uppercase tracking-wide">
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                AUCTION_ID: #{bid.auction_id}
                {live && <span className="size-1 animate-pulse rounded-full bg-amber-300" />}
              </span>
              <span className="text-stone-400">PRODUCT_ID: #{bid.product_id}</span>
            </div>
            <Link
              to={`/auction/${bid.auction_id}`}
              className="font-display text-xl leading-snug text-stone-100 transition hover:text-amber-200"
            >
              {bid.product_name}
            </Link>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className={`rounded-sm border px-2 py-0.5 text-xs font-semibold tracking-[0.15em] ${st.cls}`}>
                {st.label}
              </span>
              <span className="font-mono text-xs text-stone-400">
                Tiền cọc: {formatUsd(bid.deposit.required_amount)} [{bid.deposit.status}]
              </span>
            </div>
          </div>
        </div>

        {/* 3 chỉ số */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-zinc-800/60 pt-5 sm:grid-cols-3">
          <Metric label="GIÁ ĐẶT" note={amountNote(bid)}>
            <span className="text-amber-300">{formatUsd(amount)}</span>
          </Metric>
          <Metric label="BƯỚC GIÁ" note="Bước tối thiểu">
            <span className="text-stone-100">+{formatUsd(bid.bid_increment)}</span>
          </Metric>
          <EndTimeMetric bid={bid} onExpired={onChanged} />
        </div>
      </div>

      {/* Hành động */}
      {live ? <LivePanel bid={bid} /> : <ArchivePanel bid={bid} />}
    </article>
  )
}