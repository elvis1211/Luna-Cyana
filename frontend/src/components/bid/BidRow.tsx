import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import { autoBidService } from '../../services/autoBidService'
import { getErrorMessage } from '../../services/apiError'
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
      return `Start: ${formatUsd(b.start_price)}`
    case 'OUTBID':
      return `Highest: ${formatUsd(b.current_price)}`
    case 'WON':
      return `Hammer: ${formatUsd(b.hammer_price ?? b.my_bid_amount)}`
    case 'LOST':
      return `Sold at: ${formatUsd(b.hammer_price ?? b.current_price)}`
    case 'CANCELLED':
      return 'Auction cancelled'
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
      <span className="font-mono text-[10px] uppercase tracking-wider text-stone-400">{label}</span>
      <div className="whitespace-nowrap text-base font-semibold tabular-nums">{children}</div>
      <span className="whitespace-nowrap text-[11px] text-stone-500">{note}</span>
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
      <Metric label="END_TIME (REMAINING)" note="Auto-extend: ON" className={END_SPAN}>
        <span className="inline-flex items-center gap-2 text-emerald-400">
          <span className="size-2 animate-pulse rounded-full bg-stone-100" />
          {pad2(c.h)}h {pad2(c.m)}m {pad2(c.s)}s
        </span>
      </Metric>
    )
  }
  return (
    <Metric
      label="END_TIME"
      note={bid.status === 'CANCELLED' ? 'Cancelled' : live ? 'Finalizing…' : 'Closed'}
      className={END_SPAN}
    >
      <span className="text-stone-300">{live ? 'Ending…' : formatShortDate(bid.end_time)}</span>
    </Metric>
  )
}

// ─── Panel Auto-Bid (bid còn đang chạy) ──────────────────────────────────────

const digits = (v: string) => v.replace(/\D/g, '')

const fieldCls =
  'w-full rounded-sm border border-zinc-700/60 bg-stone-950 px-3 py-2 text-sm tabular-nums text-stone-200 ' +
  'placeholder:text-neutral-600 focus:border-amber-300 focus:outline-none'

function AutoBidPanel({ bid, onSaved }: { bid: MyBid; onSaved?: () => void }) {
  const nextMin = bid.current_price + bid.bid_increment
  const minInc = bid.bid_increment // bước giá tối thiểu của phiên: server từ chối bid_increment nhỏ hơn
  const saved = bid.auto_bid
  const [activeMax, setActiveMax] = useState<number | null>(saved?.is_active ? saved.max_bid_amount : null)
  const [activeInc, setActiveInc] = useState<number | null>(saved?.is_active ? saved.bid_increment : null)
  // Đã bật (ở phòng đấu giá hoặc ở đây): điền đúng số đã lưu -> chỉ việc sửa. Chưa bật: điền sẵn gợi ý -> bấm Enable là chạy.
  const [max, setMax] = useState(String(saved && saved.max_bid_amount >= nextMin ? saved.max_bid_amount : nextMin + 5 * minInc))
  const [inc, setInc] = useState(String(saved && saved.bid_increment >= minInc ? saved.bid_increment : minInc))
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const submit = async () => {
    const maxN = Number(max)
    const incN = Number(inc)
    if (!incN || incN < minInc)
      return setNote({ kind: 'error', text: `Bid increment must be at least ${formatUsd(minInc)} (the auction's minimum).` })
    if (maxN < nextMin) return setNote({ kind: 'error', text: `Max bid must be at least ${formatUsd(nextMin)}.` })
    setSaving(true)
    setNote(null)
    try {
      const res = await autoBidService.upsert(bid.auction_id, { max_bid_amount: maxN, bid_increment: incN })
      // Server có thể lưu nhưng báo LIMIT_EXCEEDED (đã có người trần cao hơn) -> không hiển thị "Active"
      const active = res.status === 'ACTIVE'
      setActiveMax(active ? res.max_bid_amount : null)
      setActiveInc(active ? res.bid_increment : null)
      setNote({ kind: active ? 'ok' : 'error', text: res.message })
      onSaved?.() // báo trang tải lại: server có thể vừa đặt giá thay bạn nên BID_AMOUNT/status/thống kê đã đổi
    } catch (err) {
      setNote({ kind: 'error', text: getErrorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-zinc-800/60 bg-stone-900/60 p-4">
      <Link
        to={`/auction/${bid.auction_id}`}
        className="grid place-items-center rounded-sm bg-amber-300 py-2.5 text-sm font-semibold text-yellow-950 transition hover:bg-amber-200"
      >
        Join Live Saleroom
      </Link>

      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
        <span className="inline-flex items-center gap-1 text-amber-300">
          <Icon name="bolt" className="text-sm" /> Auto-Bid / Proxy Protocol
        </span>
        {activeMax ? (
          <span className="text-emerald-400">
            Active: {formatUsd(activeMax)}
            {activeInc ? ` · +${formatUsd(activeInc)}` : ''}
          </span>
        ) : (
          <span className="text-stone-500">Inactive</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[11px] text-stone-400">Max Bid Amount</span>
          <input
            inputMode="numeric"
            value={max ? formatUsd(Number(max)) : ''}
            placeholder={formatUsd(nextMin)}
            onChange={(e) => setMax(digits(e.target.value))}
            className={fieldCls}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[11px] text-stone-400">Bid_Increment</span>
          <input
            inputMode="numeric"
            value={inc ? `+${formatUsd(Number(inc))}` : ''}
            placeholder={`+${formatUsd(bid.bid_increment)}`}
            onChange={(e) => setInc(digits(e.target.value))}
            className={fieldCls}
          />
        </label>
      </div>

      <button
        onClick={() => void submit()}
        disabled={saving}
        className="rounded-sm bg-zinc-800 py-2.5 text-xs font-semibold text-stone-200 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? 'Saving…' : activeMax ? 'Save Auto-Bid' : 'Enable Auto-Bid'}
      </button>

      {note && (
        <p role={note.kind === 'error' ? 'alert' : 'status'} className={`text-xs ${note.kind === 'error' ? 'text-red-400' : 'text-emerald-400'}`}>
          {note.text}
        </p>
      )}
    </div>
  )
}

/** Panel cho bid đã kết thúc */
function ArchivePanel({ bid }: { bid: MyBid }) {
  return (
    <div className="grid place-items-center rounded-lg border border-zinc-800/60 bg-stone-900/60 p-4">
      <Link
        to={`/auction/${bid.auction_id}`}
        className="w-full rounded-sm bg-zinc-800 py-2.5 text-center text-xs font-semibold text-stone-200 transition hover:bg-zinc-700"
      >
        View Lot Archive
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
    <article className="grid items-center gap-x-5 gap-y-5 rounded-xl border border-zinc-800/60 bg-stone-950 p-5 xl:grid-cols-[minmax(0,1fr)_410px_320px]">
      {/* Ảnh + thông tin */}
      <div className="flex min-w-0 items-center gap-4">
        <Thumb bid={bid} />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <div className="flex flex-col gap-0.5 font-mono text-[11px] uppercase tracking-wide">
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
          <span className={`rounded-sm border px-2 py-0.5 text-[10px] font-semibold tracking-[0.15em] ${st.cls}`}>
            {st.label}
          </span>
          <p className="rounded-sm border border-zinc-800/60 bg-stone-900/50 px-2 py-1.5 font-mono text-[11px] text-stone-300">
            Deposit (Required_Amount): {formatUsd(bid.deposit.required_amount)} [{bid.deposit.status}]
          </p>
        </div>
      </div>

      {/* 3 chỉ số */}
      <div className="grid grid-cols-2 gap-4 border-y border-zinc-800/60 py-4 sm:grid-cols-3 xl:grid-cols-[1fr_1fr_1.3fr] xl:border-x xl:border-y-0 xl:px-5 xl:py-0">
        <Metric label="BID_AMOUNT" note={amountNote(bid)}>
          <span className="text-amber-300">{formatUsd(amount)}</span>
        </Metric>
        <Metric label="BID_INCREMENT" note="Min Increment">
          <span className="text-stone-100">+{formatUsd(bid.bid_increment)}</span>
        </Metric>
        <EndTimeMetric bid={bid} onExpired={onChanged} />
      </div>

      {/* Hành động */}
      {live ? <AutoBidPanel bid={bid} onSaved={onChanged} /> : <ArchivePanel bid={bid} />}
    </article>
  )
}