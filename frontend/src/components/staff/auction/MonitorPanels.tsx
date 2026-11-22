import { useState } from 'react'
import type { FormEvent, RefObject } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { Photo } from '../review/ReviewGallery'
import { getErrorMessage } from '../../../services/apiError'
import type { AuctionMonitor, CancelReasonCode, MonitorBid } from '../../../types/staffAuction'
import { formatDong } from '../../../utils/format'
import { STAFF_AUCTION_PATHS } from '../../../utils/staffPaths'
import { auctionCard, auctionGhostButton } from './auctionOpsStyles'
import { CANCEL_REASONS } from './monitorConfig'

const time = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const decimal2 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const shortMoney = (n: number) => (n >= 1e9 ? `${decimal2.format(n / 1e9)} tỷ` : `${decimal2.format(n / 1e6)} tr`)

const panelTitle = 'flex items-center gap-3 text-xl font-bold text-luna-text'
const inputBase =
  'h-11 w-full rounded-lg border border-white/10 bg-luna-bg px-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none disabled:opacity-50'


const SUSPEND_REASONS = ['Đặt giá ảo liên tục', 'Nghi vấn thông đồng nâng giá', 'Không đủ năng lực thanh toán', 'Quấy rối phiên đấu giá']

const bidderLabel = (alias: string) => `#${alias}`

/** Kết quả một thao tác can thiệp, hiển thị ngay dưới khối tương ứng */
type Feedback = { ok: boolean; text: string } | null

function FeedbackLine({ value }: { value: Feedback }) {
  if (!value) return null
  return (
    <p role={value.ok ? 'status' : 'alert'} className={`flex items-start gap-1.5 text-xs ${value.ok ? 'text-luna-primary' : 'text-luna-danger'}`}>
      <Icon name={value.ok ? 'check_circle' : 'error'} className="text-sm" /> {value.text}
    </p>
  )
}

/** Can thiệp ngoại lệ: rút bid lỗi nhập liệu, khóa tài khoản quấy rối */
export function InterventionPanel({
  monitor,
  disabled,
  onRetract,
  onSuspendBidder,
}: {
  monitor: AuctionMonitor
  disabled: boolean
  onRetract: (bidId: string, reason: string) => Promise<void>
  onSuspendBidder: (alias: string, reason: string) => Promise<void>
}) {
  const [bidId, setBidId] = useState('')
  const [alias, setAlias] = useState('')
  const [reason, setReason] = useState(SUSPEND_REASONS[0])
  const [busy, setBusy] = useState<'retract' | 'suspend' | null>(null)
  const [retractMsg, setRetractMsg] = useState<Feedback>(null)
  const [suspendMsg, setSuspendMsg] = useState<Feedback>(null)
  const retractable = monitor.bids.filter((b) => b.status !== 'RETRACTED').slice(0, 8)
  const activeBidders = monitor.bidders.filter((b) => !b.suspended)

  async function retract(e: FormEvent) {
    e.preventDefault()
    const bid = retractable.find((b) => b.bid_id === bidId)
    if (!bid) return
    setBusy('retract')
    setRetractMsg(null)
    try {
      await onRetract(bid.bid_id, 'Lỗi nhập liệu của người đặt giá')
      setRetractMsg({ ok: true, text: `Đã rút lượt ${formatDong(bid.amount)} của ${bidderLabel(bid.bidder_alias)}.` })
      setBidId('')
    } catch (cause) {
      setRetractMsg({ ok: false, text: getErrorMessage(cause) })
    } finally {
      setBusy(null)
    }
  }

  async function suspend(e: FormEvent) {
    e.preventDefault()
    if (!alias) return
    setBusy('suspend')
    setSuspendMsg(null)
    try {
      await onSuspendBidder(alias, reason)
      setSuspendMsg({ ok: true, text: `Đã khóa quyền đặt giá của ${bidderLabel(alias)}; các lượt giá của tài khoản này bị hủy.` })
      setAlias('')
    } catch (cause) {
      setSuspendMsg({ ok: false, text: getErrorMessage(cause) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="intervene-title" className={`${auctionCard} p-5`}>
      <h2 id="intervene-title" className={panelTitle}>
        <Icon name="admin_panel_settings" className="text-2xl text-luna-primary" />
        Can thiệp ngoại lệ chuyên viên
      </h2>
      <p className="mt-2 text-sm leading-6 text-luna-muted">
        Mọi thao tác dưới đây được ghi vào nhật ký kiểm toán không thể xóa và tự động thông báo đến Hội đồng giám sát sàn.
      </p>

      <form onSubmit={retract} className="mt-4 flex flex-col gap-3 rounded-xl bg-luna-bg/70 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-luna-text">
          <Icon name="undo" className="text-lg text-luna-primary" /> Rút lại lượt đặt giá do lỗi nhập liệu
        </p>
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Lượt đặt giá cần rút</span>
            <select value={bidId} onChange={(e) => setBidId(e.target.value)} disabled={disabled} className={`${inputBase} appearance-none pr-8`}>
              <option value="">Chọn lượt đặt giá…</option>
              {retractable.map((b) => (
                <option key={b.bid_id} value={b.bid_id}>
                  {time.format(new Date(b.at))} · {bidderLabel(b.bidder_alias)} · {formatDong(b.amount)}
                </option>
              ))}
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          </label>
          <button type="submit" disabled={disabled || !bidId || busy != null} className={`${auctionGhostButton} shrink-0`}>
            {busy === 'retract' ? 'Đang rút…' : 'Hủy bid này'}
          </button>
        </div>
        <p className="text-xs leading-5 text-luna-muted">
          Chỉ áp dụng khi người đặt giá báo nhầm số trong vòng 10 giây và có xác nhận của điều hành viên.
        </p>
        <FeedbackLine value={retractMsg} />
      </form>

      <form onSubmit={suspend} className="mt-3 flex flex-col gap-3 rounded-xl bg-luna-bg/70 p-4">
        <p className="flex items-center gap-2 text-sm font-bold text-luna-text">
          <Icon name="block" className="text-lg text-luna-danger" /> Khóa tài khoản quấy rối đấu giá
        </p>
        <div className="grid grid-cols-1 gap-2">
          <label className="relative">
            <span className="sr-only">Người tham gia</span>
            <select value={alias} onChange={(e) => setAlias(e.target.value)} disabled={disabled} className={`${inputBase} appearance-none pr-8`}>
              <option value="">Chọn người tham gia…</option>
              {activeBidders.map((b) => (
                <option key={b.alias} value={b.alias}>
                  {bidderLabel(b.alias)}
                  {b.vip ? ' (VIP)' : ''}
                </option>
              ))}
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          </label>
          <label className="relative">
            <span className="sr-only">Lý do khóa</span>
            <select value={reason} onChange={(e) => setReason(e.target.value)} disabled={disabled} className={`${inputBase} appearance-none pr-8`}>
              {SUSPEND_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          </label>
        </div>
        <button
          type="submit"
          disabled={disabled || !alias || busy != null}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-luna-danger/40 bg-luna-danger-fill px-4 text-sm font-semibold text-luna-danger transition hover:border-luna-danger disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon name="lock_person" className="text-lg" />
          {busy === 'suspend' ? 'Đang khóa…' : 'Khóa quyền đặt giá và giữ tiền cọc'}
        </button>
        <FeedbackLine value={suspendMsg} />
      </form>
    </section>
  )
}

/** Giao thức hủy phiên khẩn cấp: bắt buộc chọn lý do + OTP vận hành */
export function CancelPanel({
  disabled,
  onCancel,
  focusRef,
}: {
  disabled: boolean
  onCancel: (reason: CancelReasonCode, otp: string) => Promise<void>
  focusRef: RefObject<HTMLSelectElement | null>
}) {
  const [reason, setReason] = useState<CancelReasonCode | ''>('')
  const [otp, setOtp] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!reason) return setError('Vui lòng chọn lý do trình Hội đồng.')
    if (!/^\d{6}$/.test(otp)) return setError('Mã OTP vận hành gồm 6 chữ số.')
    setBusy(true)
    setError(null)
    try {
      await onCancel(reason, otp)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setReason('')
    setOtp('')
    setError(null)
  }

  return (
    <section aria-labelledby="cancel-title" className="rounded-2xl border border-luna-danger/20 bg-[linear-gradient(160deg,#2a1520_0%,#061b2a_60%)] p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 id="cancel-title" className="flex items-center gap-3 text-xl font-bold text-luna-danger">
          <Icon name="warning" className="text-2xl" /> Giao thức hủy phiên khẩn cấp
        </h2>
        <span className="shrink-0 rounded-md bg-luna-danger-fill px-2 py-1 text-[0.6875rem] font-bold uppercase text-luna-danger">Cảnh báo cao</span>
      </div>
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-3 rounded-xl border border-luna-danger/20 bg-luna-danger-fill/40 p-4">
        <p className="flex items-start gap-2 text-sm leading-6 text-luna-danger">
          <Icon name="gavel" className="mt-0.5 text-lg" />
          Hủy phiên sẽ dừng nhận giá ngay lập tức và tự động hoàn trả 100% tiền ký quỹ cho toàn bộ người tham gia. Thao tác không thể hoàn tác.
        </p>
        <label htmlFor="cancel-reason" className="text-xs font-bold uppercase tracking-wider text-luna-body">
          Lý do bắt buộc trình Hội đồng
        </label>
        <div className="relative">
          <select
            id="cancel-reason"
            ref={focusRef}
            value={reason}
            onChange={(e) => setReason(e.target.value as CancelReasonCode)}
            disabled={disabled}
            className={`${inputBase} appearance-none pr-8`}
          >
            <option value="">Chọn lý do…</option>
            {CANCEL_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
        </div>
        <label htmlFor="cancel-otp" className="text-xs font-bold uppercase tracking-wider text-luna-body">
          Mã phê duyệt bảo mật (OTP vận hành)
        </label>
        <input
          id="cancel-otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
          disabled={disabled}
          placeholder="Nhập mã 6 chữ số…"
          className={`${inputBase} tabular-nums ${otp ? 'tracking-[0.3em]' : ''}`}
        />
        {error && (
          <p role="alert" className="flex items-start gap-1.5 text-xs text-luna-danger">
            <Icon name="error" className="text-sm" /> {error}
          </p>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <button
            type="submit"
            disabled={disabled || busy}
            className="min-h-12 rounded-lg bg-luna-danger px-4 text-sm font-bold uppercase text-luna-danger-fill shadow-[0_6px_20px_rgb(255_108_108/0.25)] transition hover:bg-luna-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Đang hủy phiên…' : 'Xác nhận hủy phiên & hoàn cọc'}
          </button>
          <button type="button" onClick={reset} disabled={busy} className={auctionGhostButton}>
            Hủy lệnh
          </button>
        </div>
      </form>
    </section>
  )
}

/** Biểu đồ bước nhảy giá theo các lượt còn hiệu lực */
function PriceSteps({ bids }: { bids: MonitorBid[] }) {
  const points = bids
    .filter((b) => b.status !== 'RETRACTED')
    .slice(0, 20)
    .reverse()
  if (points.length < 2) return <p className="py-8 text-center text-sm text-luna-muted">Chưa đủ dữ liệu để vẽ biểu đồ.</p>
  const min = Math.min(...points.map((p) => p.amount))
  const max = Math.max(...points.map((p) => p.amount))
  const W = 600
  const H = 120
  const x = (i: number) => (i / (points.length - 1)) * W
  const y = (v: number) => (max === min ? H / 2 : H - 8 - ((v - min) / (max - min)) * (H - 24))
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.amount).toFixed(1)}`).join(' ')
  return (
    <figure className="rounded-xl bg-luna-bg/70 p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="font-bold uppercase tracking-wider text-luna-body">Biểu đồ bước nhảy giá</span>
        <span className="tabular-nums text-luna-muted">
          Thấp nhất <b className="text-luna-text">{shortMoney(min)}</b> · Cao nhất <b className="text-luna-primary">{shortMoney(max)}</b>
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-3 h-28 w-full" role="img" aria-label={`Giá tăng từ ${shortMoney(min)} lên ${shortMoney(max)} qua ${points.length} lượt`}>
        <defs>
          <linearGradient id="price-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgb(116 220 229)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="rgb(116 220 229)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#price-area)" />
        <path d={line} fill="none" stroke="rgb(116 220 229)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        <circle cx={x(points.length - 1)} cy={y(points[points.length - 1].amount)} r="4" fill="rgb(116 220 229)" />
      </svg>
    </figure>
  )
}

const BID_STATUS: Record<MonitorBid['status'], { text: string; className: string }> = {
  LEADING: { text: 'Dẫn đầu', className: 'bg-luna-primary/15 text-luna-primary' },
  OUTBID: { text: 'Bị vượt', className: 'bg-white/5 text-luna-muted' },
  RETRACTED: { text: 'Đã rút', className: 'bg-luna-danger-fill text-luna-danger' },
}

/** Lịch sử đặt giá + xuất CSV kiểm toán */
export function BidHistory({ monitor, pollSeconds }: { monitor: AuctionMonitor; pollSeconds: number }) {
  const [showAll, setShowAll] = useState(false)
  const rows = showAll ? monitor.bids : monitor.bids.slice(0, 5)

  function exportCsv() {
    const header = ['Thời gian', 'Người đặt giá', 'Kênh', 'Số tiền (VND)', 'Trạng thái']
    const lines = monitor.bids.map((b) => [new Date(b.at).toISOString(), bidderLabel(b.bidder_alias), b.channel, String(b.amount), BID_STATUS[b.status].text])
    const csv = [header, ...lines].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n')
    // BOM để Excel đọc đúng tiếng Việt UTF-8
    const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `kiem-toan-dat-gia-lo-${monitor.lot.lot_no}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section aria-labelledby="bid-history-title" className={`${auctionCard} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="bid-history-title" className={panelTitle}>
          <Icon name="history" className="text-2xl text-luna-primary" /> Lịch sử đặt giá trực tiếp
        </h2>
        <span className="inline-flex items-center gap-2 text-xs text-luna-muted">
          <span aria-hidden className="size-2 animate-pulse rounded-full bg-luna-primary" /> Tự cập nhật mỗi {pollSeconds} giây
        </span>
      </div>
      <div className="mt-4">
        <PriceSteps bids={monitor.bids} />
      </div>
      <ul className="mt-4 flex flex-col gap-2">
        {rows.map((b) => {
          const st = BID_STATUS[b.status]
          return (
            <li
              key={b.bid_id}
              className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-4 py-3 sm:grid-cols-[5rem_7rem_minmax(0,1fr)_auto_auto] ${
                b.status === 'LEADING' ? 'bg-luna-primary/[0.06] ring-1 ring-luna-primary/25' : 'bg-luna-bg/70'
              }`}
            >
              <time className="text-xs tabular-nums text-luna-muted">{time.format(new Date(b.at))}</time>
              <span className="truncate text-sm font-bold text-luna-text">{bidderLabel(b.bidder_alias)}</span>
              <span className="hidden truncate text-xs text-luna-muted sm:block">{b.channel}</span>
              <span className={`col-span-2 text-right text-base font-bold tabular-nums sm:col-span-1 ${b.status === 'RETRACTED' ? 'text-luna-muted line-through' : b.status === 'LEADING' ? 'text-luna-primary' : 'text-luna-text'}`}>
                {formatDong(b.amount)}
              </span>
              <span className={`justify-self-end rounded-md px-2 py-0.5 text-xs font-semibold ${st.className}`}>{st.text}</span>
            </li>
          )
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-luna-muted">
        <span className="inline-flex items-center gap-1.5">
          <Icon name="verified_user" className="text-sm text-luna-primary" />
          {monitor.ledger_signed ? 'Nhật ký đặt giá đã ký số SHA-256' : 'Nhật ký chưa được ký số'}
        </span>
        <span className="flex gap-4">
          {monitor.bids.length > 5 && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="font-semibold text-luna-body hover:text-luna-primary">
              {showAll ? 'Thu gọn' : `Xem tất cả ${monitor.bids.length} lượt`}
            </button>
          )}
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1 font-semibold text-luna-primary hover:text-luna-primary-soft">
            Xuất file kiểm toán .CSV <Icon name="download" className="text-base" />
          </button>
        </span>
      </div>
    </section>
  )
}

/** Các lot kế tiếp trong phiên */
export function UpcomingLots({ monitor }: { monitor: AuctionMonitor }) {
  return (
    <section aria-labelledby="upcoming-title" className={`${auctionCard} p-5`}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="upcoming-title" className={panelTitle}>
          <Icon name="queue_play_next" className="text-2xl text-luna-primary" /> Các lô tiếp theo
        </h2>
        <span className="shrink-0 text-xs text-luna-muted">Còn lại: {String(monitor.upcoming.length).padStart(2, '0')} lô</span>
      </div>
      <ul className="mt-4 flex flex-col gap-3">
        {monitor.upcoming.map((lot) => (
          <li key={lot.lot_no} className="flex items-center gap-3 rounded-xl bg-luna-bg/70 p-3">
            <Photo url={lot.image_url} alt={lot.title} className="size-14 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-xs text-luna-muted">
                Lô {String(lot.lot_no).padStart(2, '0')}
                <span className="rounded bg-white/5 px-1.5 py-0.5 text-[0.625rem] font-semibold text-luna-body">Chờ lên sàn</span>
              </p>
              <p className="truncate font-bold text-luna-text">{lot.title}</p>
              <p className="text-xs text-luna-muted">
                Khởi điểm: <b className="tabular-nums text-luna-text">{formatDong(lot.opening_bid)}</b>
              </p>
            </div>
            <Link
              to={`${STAFF_AUCTION_PATHS.sessions}?auction=${encodeURIComponent(monitor.auction_id)}`}
              aria-label={`Cấu hình lô ${lot.title}`}
              title="Cấu hình lô"
              className={`${auctionGhostButton} w-10 shrink-0 px-0!`}
            >
              <Icon name="tune" className="text-lg" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
