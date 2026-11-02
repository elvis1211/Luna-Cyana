import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ProductImage } from '../common/ProductImage'
import { useCountdown } from '../../hooks/useCountdown'
import { compactMoney, daysUntilLabel, formatOpenDate } from '../../utils/auctionTime'
import { formatUsd, pad2 } from '../../utils/format'
import { Icon } from '../common/Icon'
import type { SellerAuction, SellerAuctionFormat, SellerAuctionStatus } from '../../types/sellerAuction'

// ─── Cấu hình hiển thị ───────────────────────────────────────────────────────

const FORMAT_LABEL: Record<SellerAuctionFormat, string> = {
  LIVE_STREAMING: 'Live Streaming',
  TIMED: 'Timed Auction',
  EVENING_SALE: 'Evening Sale',
}

const BADGE: Record<SellerAuctionStatus, { label: string; cls: string }> = {
  ACTIVE: { label: 'Live', cls: 'bg-red-500/90 text-white' },
  SCHEDULED: { label: 'Soon', cls: 'border border-sky-400/40 bg-sky-500/20 text-sky-300' },
  DRAFT: { label: 'Draft', cls: 'border border-amber-300/40 bg-amber-400/10 text-amber-300' },
  PENDING_REVIEW: { label: 'In Review', cls: 'border border-amber-300/40 bg-amber-400/10 text-amber-300' },
  REJECTED: { label: 'Rejected', cls: 'border border-red-400/40 bg-red-500/10 text-red-300' },
  ENDED: { label: 'Ended', cls: 'bg-zinc-700/90 text-stone-300' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-zinc-800/90 text-stone-400 border border-zinc-700/60' },
}

const SIDE_TAG: Record<SellerAuctionStatus, (a: SellerAuction) => string> = {
  ACTIVE: () => 'Live',
  SCHEDULED: (a) => daysUntilLabel(a.start_time),
  DRAFT: () => 'Draft in progress',
  PENDING_REVIEW: () => 'Waiting for staff review',
  REJECTED: () => 'Rejected by staff',
  ENDED: (a) => (a.hammer_price ? 'Sold' : 'Unsold'),
  CANCELLED: () => 'Cancelled',
}

const btnGhost =
  'rounded-sm border border-zinc-700/60 px-4 py-2 text-xs font-semibold text-stone-300 transition hover:border-zinc-500 hover:text-stone-100'
const btnAccent =
  'rounded-sm border border-amber-300/40 bg-amber-300/10 px-4 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-300 hover:text-yellow-950'

// ─── Ô con ───────────────────────────────────────────────────────────────────

function Metric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs uppercase tracking-widest text-stone-500">{label}</span>
      <div className="whitespace-nowrap text-sm font-semibold tabular-nums">{children}</div>
    </div>
  )
}

const Usd = () => <span className="ml-1 text-xs font-normal text-stone-500">VND</span>

function EstimateRange({ a }: { a: SellerAuction }) {
  return (
    <span className="text-stone-100">
      {compactMoney(a.estimate_low)} – {compactMoney(a.estimate_high)}
      <Usd />
    </span>
  )
}

function Thumb({ a }: { a: SellerAuction }) {
  const b = BADGE[a.status]
  const ended = a.status === 'ENDED' || a.status === 'CANCELLED'

  return (
    <div
      className={`relative h-36 w-full overflow-hidden rounded-lg border border-zinc-800/60 bg-gradient-to-br from-stone-800 to-stone-950 sm:h-full ${
        ended ? 'grayscale' : ''
      }`}
    >
      <ProductImage src={a.image_url} alt={a.product_name} />
      <span
        className={`absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wider shadow-lg ${b.cls}`}
      >
        {a.status === 'ACTIVE' && (
          <span className="relative flex size-1.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
            <span className="relative inline-flex size-1.5 rounded-full bg-white" />
          </span>
        )}
        {a.status === 'ENDED' && a.hammer_price ? 'Sold' : b.label}
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-stone-950/70 py-1 text-center text-xs font-semibold uppercase tracking-[0.2em] text-stone-300 backdrop-blur-sm">
        {a.category}
      </span>
    </div>
  )
}

/** Đồng hồ đếm ngược — chỉ dùng cho auction ACTIVE */
function EndsIn({ endTime }: { endTime: string }) {
  const c = useCountdown(endTime)
  if (!c) return null
  return <span className="text-red-400">{`${pad2(c.h)}:${pad2(c.m)}:${pad2(c.s)}`}</span>
}

function Metrics({ a }: { a: SellerAuction }) {
  switch (a.status) {
    case 'ACTIVE':
      return (
        <>
          <Metric label="Current bid">
            <span className="text-amber-300">{formatUsd(a.current_bid ?? 0)}</span>
          </Metric>
          <Metric label="Bids">
            <span className="text-stone-100">{a.bid_count}</span>
          </Metric>
          <Metric label="Bidders">
            <span className="text-stone-100">{a.bidder_count}</span>
          </Metric>
          <Metric label="Ends in">
            <EndsIn endTime={a.end_time} />
          </Metric>
        </>
      )
    case 'SCHEDULED':
      return (
        <>
          <Metric label="Estimate">
            <EstimateRange a={a} />
          </Metric>
          <Metric label="Pre-registered">
            <span className="text-stone-100">{a.pre_registered}</span>
          </Metric>
          <Metric label="Opens">
            <span className="text-sky-300">{formatOpenDate(a.start_time)}</span>
          </Metric>
        </>
      )
    case 'DRAFT':
      return (
        <>
          <Metric label="Estimate">
            <EstimateRange a={a} />
          </Metric>
          <Metric label="Status">
            <span className="text-amber-300 font-medium">Unpublished draft</span>
          </Metric>
          <Metric label="Planned opening">
            <span className="text-stone-300">{formatOpenDate(a.start_time)}</span>
          </Metric>
        </>
      )
    case 'PENDING_REVIEW':
    case 'REJECTED':
      return (
        <>
          <Metric label="Estimate">
            <EstimateRange a={a} />
          </Metric>
          <Metric label="Status">
            {a.status === 'REJECTED'
              ? <span className="text-red-300 font-medium">Rejected by staff</span>
              : <span className="text-amber-300 font-medium">Waiting for staff</span>}
          </Metric>
          <Metric label="Planned opening">
            <span className="text-stone-300">{formatOpenDate(a.start_time)}</span>
          </Metric>
        </>
      )
    case 'CANCELLED':
      return (
        <>
          <Metric label="Status">
            <span className="text-red-400 font-medium">Cancelled</span>
          </Metric>
          <Metric label="Recorded bids">
            <span className="text-stone-400">{a.bid_count}</span>
          </Metric>
          <Metric label="Archive">
            <span className="text-stone-500">Not active</span>
          </Metric>
        </>
      )
    default:
      // ENDED
      return (
        <>
          <Metric label="Hammer result">
            {a.hammer_price ? (
              <span className="text-emerald-400 font-semibold">{formatUsd(a.hammer_price)}</span>
            ) : (
              <span className="text-stone-400">Unsold (No bid)</span>
            )}
          </Metric>
          <Metric label="Total bids">
            <span className="text-stone-300">{a.bid_count}</span>
          </Metric>
          <Metric label="Settlement">
            {a.settlement_status === 'COMPLETED' ? (
              <span className="text-emerald-400">✓ Completed</span>
            ) : a.settlement_status === 'AWAITING_PAYMENT' ? (
              <span className="text-amber-300">Awaiting payment</span>
            ) : (
              <span className="text-stone-500">—</span>
            )}
          </Metric>
        </>
      )
  }
}

function Actions({ a }: { a: SellerAuction }) {
  if (a.status === 'DRAFT' || a.status === 'PENDING_REVIEW' || a.status === 'REJECTED') {
    return (
      <div className="flex w-full flex-col gap-1.5 sm:w-auto">
        <Link
          to={`/seller/auction/${encodeURIComponent(a.auction_id)}/edit`}
          className="nx-gold inline-flex items-center justify-center gap-1.5 rounded-sm bg-amber-300 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-yellow-950 transition hover:bg-amber-200"
        >
          <Icon name="edit" className="text-sm" />
          {a.status === 'DRAFT' ? 'Edit Draft' : 'Edit'}
        </Link>
        <Link
          to={`/seller/auction/${encodeURIComponent(a.auction_id)}`}
          className={`${btnGhost} inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-wider`}
        >
          <Icon name="visibility" className="text-xs" />
          Details
        </Link>
      </div>
    )
  }

  if (a.status === 'SCHEDULED') {
    return (
      <div className="flex w-full flex-col gap-1.5 sm:w-auto">
        <Link
          to={`/seller/auction/${encodeURIComponent(a.auction_id)}/edit`}
          className="inline-flex items-center justify-center gap-1.5 rounded-sm border border-amber-300/60 bg-amber-300/10 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-300 transition hover:bg-amber-300 hover:text-yellow-950"
        >
          <Icon name="edit_calendar" className="text-sm" />
          Edit Schedule
        </Link>
        <Link
          to={`/seller/auction/${encodeURIComponent(a.auction_id)}`}
          className={`${btnGhost} inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-wider`}
        >
          <Icon name="visibility" className="text-xs" />
          Details
        </Link>
      </div>
    )
  }

  return (
    <Link
      to={`/seller/auction/${encodeURIComponent(a.auction_id)}`}
      className={`${a.status === 'ACTIVE' ? btnAccent : btnGhost} inline-flex items-center justify-center gap-2 whitespace-nowrap px-5 py-3 text-xs uppercase tracking-wider`}
    >
      <Icon name="visibility" className="text-base" />
      View Details
    </Link>
  )
}

// ─── Row ─────────────────────────────────────────────────────────────────────

export function SellerAuctionRow({ auction: a }: { auction: SellerAuction }) {
  const ended = a.status === 'ENDED' || a.status === 'CANCELLED'
  const live = a.status === 'ACTIVE'

  return (
    <article
      className={`group relative grid gap-5 overflow-hidden rounded-lg border p-4 pl-5 transition duration-300 sm:grid-cols-[14rem_minmax(0,1fr)_11rem] sm:gap-6 sm:p-6 sm:pl-6 ${
        ended
          ? 'border-zinc-800/40 bg-[#111a2e] opacity-75 hover:opacity-100'
          : a.status === 'DRAFT'
            ? 'border-amber-300/30 bg-[#111a2e] hover:border-amber-300/60'
            : 'border-amber-300/25 bg-[#111a2e] hover:border-amber-300/50'
      }`}
    >
      <span
        className={`absolute inset-y-0 left-0 w-1.5 ${
          live ? 'bg-amber-300' : a.status === 'DRAFT' ? 'bg-amber-400/60' : 'bg-stone-500'
        }`}
      />
      <Thumb a={a} />

      <div className="min-w-0">
        <Link
          to={
            a.status === 'DRAFT'
              ? `/seller/auction/${encodeURIComponent(a.auction_id)}/edit`
              : `/seller/auction/${encodeURIComponent(a.auction_id)}`
          }
          className={`block font-display text-lg font-medium leading-snug transition sm:text-xl ${
            ended ? 'text-stone-300' : 'text-stone-100 group-hover:text-amber-300'
          }`}
        >
          {a.product_name}
        </Link>
        <p className="mt-1 text-xs text-stone-500">
          #{a.auction_id} · {a.category} · {FORMAT_LABEL[a.format]}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-7 gap-y-2">
          <Metrics a={a} />
        </div>
      </div>

      <div className="flex flex-row items-center justify-between gap-2 border-t border-white/5 pt-3 sm:flex-col sm:justify-center sm:border-l sm:border-t-0 sm:pt-0">
        <span className="hidden rounded-sm border border-zinc-800/60 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-stone-500 sm:block">
          {SIDE_TAG[a.status](a)}
        </span>
        <div className="flex gap-2">
          <Actions a={a} />
        </div>
      </div>
    </article>
  )
}
