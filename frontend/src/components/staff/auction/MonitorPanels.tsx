import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { Photo } from '../review/ReviewGallery'
import type { AuctionMonitor, MonitorBid } from '../../../types/staffAuction'
import { formatDong } from '../../../utils/format'
import { STAFF_AUCTION_PATHS } from '../../../utils/staffPaths'
import { auctionCard, auctionGhostButton } from './auctionOpsStyles'

const time = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const decimal2 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const shortMoney = (n: number) => (n >= 1e9 ? `${decimal2.format(n / 1e9)} tỷ` : `${decimal2.format(n / 1e6)} tr`)

const panelTitle = 'flex items-center gap-3 text-xl font-bold text-luna-text'
const bidderLabel = (alias: string) => `#${alias}`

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
