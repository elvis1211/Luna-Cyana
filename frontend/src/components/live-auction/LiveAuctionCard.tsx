import { Link } from 'react-router-dom'
import { formatUsd } from '../../utils/format'
import { CLOSING_MS, dhm, hms, shortUsd } from '../../utils/liveAuction'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import type { LiveAuctionItem } from '../../types/liveAuction'

const FILLED = "[font-variation-settings:'FILL'_1]"
const pill = 'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] backdrop-blur-sm'

function StatusBadge({ item, closing }: { item: LiveAuctionItem; closing: boolean }) {
  if (item.status === 'ACTIVE' && closing)
    return (
      <span className={`${pill} bg-(--nx-error-container)/80 text-(--nx-error)`}>
        <span className="size-1.5 animate-pulse rounded-full bg-(--nx-error)" /> Closing
      </span>
    )
  if (item.status === 'ACTIVE')
    return (
      <span className={`${pill} bg-black/70 text-emerald-400`}>
        <span className="size-1.5 rounded-full bg-emerald-400" /> Live
      </span>
    )
  if (item.status === 'SCHEDULED')
    return (
      <span className={`${pill} bg-black/70 text-(--nx-primary)`}>
        <span className="size-1.5 rounded-full bg-(--nx-primary)" /> Upcoming
      </span>
    )
  return <span className={`${pill} bg-(--nx-surface-high)/90 text-(--nx-text-subtle)`}>Ended</span>
}

export function LiveAuctionCard({
  item,
  now,
  view = 'grid',
  watchlisted,
  onToggleWatch,
  onBid,
  onArchive,
}: {
  item: LiveAuctionItem
  now: number
  view?: 'grid' | 'list'
  watchlisted: boolean
  onToggleWatch: () => void
  onBid: () => void
  onArchive: () => void
}) {
  const live = item.status === 'ACTIVE'
  const upcoming = item.status === 'SCHEDULED'
  const ended = !live && !upcoming
  const left = Date.parse(live ? item.end_time : item.start_time) - now
  const closing = live && left <= CLOSING_MS
  const extended = live && item.extended_minutes > 0
  const list = view === 'list'
  const lotUrl = `/auction/${encodeURIComponent(item.auction_id)}`

  // ── Dòng giá ──
  const priceLabel = live ? 'Current bid' : upcoming ? 'Starting bid' : 'Hammer price'
  const price = ended ? (item.hammer_price ?? item.current_price) : live ? item.current_price : item.starting_price
  const sideLabel = live ? 'Activity' : upcoming ? 'Pre-registrations' : 'Status'
  const sideValue = live ? (
    `${item.bid_count} bids`
  ) : upcoming ? (
    `${item.pre_registrations} verified`
  ) : (
    <span className="text-emerald-400">Realized</span>
  )

  // ── Dòng thời gian ──
  let timeEl
  if (live) {
    const tone = closing ? 'font-medium text-(--nx-error)' : extended ? 'font-medium text-(--nx-primary)' : 'text-(--nx-text-subtle)'
    const icon = closing ? 'local_fire_department' : extended ? 'timer' : 'schedule'
    timeEl = (
      <span className={`flex items-center gap-1 ${tone}`}>
        <Icon name={icon} className="text-sm" />
        {left > 0 ? `Ends in ${hms(left)}` : 'Closing…'}
      </span>
    )
  } else if (upcoming) {
    timeEl = (
      <span className="flex items-center gap-1 text-(--nx-primary)">
        <Icon name="calendar_month" className="text-sm" />
        {left > 0 ? `Starts in ${dhm(left)}` : 'Opening…'}
      </span>
    )
  } else {
    timeEl = (
      <span className="flex items-center gap-1 text-(--nx-text-subtle)">
        <Icon name="check_circle" className="text-sm" /> Auction concluded
      </span>
    )
  }
  const timeSide = live
    ? `Start ${formatUsd(item.starting_price)}`
    : upcoming
      ? item.estimate_low !== null && item.estimate_high !== null
        ? `Estimate ${shortUsd(item.estimate_low)}–${shortUsd(item.estimate_high)}`
        : ''
      : `${item.bid_count} total bids`

  return (
    <article
      className={`group flex overflow-hidden rounded-xl bg-(--nx-surface) ring-1 ring-white/5 transition hover:ring-(--nx-tertiary)/70 ${list ? 'flex-col sm:flex-row' : 'flex-col'}`}
    >
      {/* Ảnh + nhãn */}
      <div className={`relative shrink-0 overflow-hidden bg-linear-to-br from-(--nx-surface-high) to-(--nx-neutral) ${list ? 'h-52 sm:h-auto sm:w-72' : 'h-52'}`}>
        <div className={`absolute inset-0 transition duration-500 group-hover:scale-105 ${ended ? 'opacity-70 grayscale-[35%]' : ''}`}>
          <ProductImage src={item.image_url} alt={item.product_name} />
        </div>
        <div className={`pointer-events-none absolute inset-0 ${list ? 'bg-linear-to-t from-(--nx-surface)/70 to-transparent' : 'bg-linear-to-t from-(--nx-surface) via-(--nx-surface)/10 to-transparent'}`} />
        {/* Bấm ảnh -> trang chi tiết lot (nhãn / nút bookmark nằm đè lên trên) */}
        <Link to={lotUrl} aria-label={`View lot ${item.lot_number}: ${item.product_name}`} className="absolute inset-0" />

        <div className="absolute inset-x-3 top-3 flex items-start gap-2">
          <StatusBadge item={item} closing={closing} />
          {extended && (
            <span className={`${pill} bg-(--nx-primary)/90 text-(--nx-on-primary) tracking-[0.08em]`}>
              <Icon name="timer" className="text-xs" /> Extended +{item.extended_minutes}m
            </span>
          )}
          <button
            onClick={onToggleWatch}
            aria-label={watchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
            aria-pressed={watchlisted}
            className={`ml-auto grid size-8 shrink-0 place-items-center rounded-full backdrop-blur-sm transition ${
              watchlisted ? 'bg-(--nx-primary) text-(--nx-on-primary)' : 'bg-black/60 text-(--nx-text) hover:text-(--nx-primary)'
            }`}
          >
            <Icon name="bookmark" className={`text-lg ${watchlisted ? FILLED : ''}`} />
          </button>
        </div>

        <span className="absolute bottom-3 left-3 rounded bg-black/60 px-2 py-0.5 text-[10px] tracking-wide text-(--nx-text-muted) backdrop-blur-sm">
          LOT #{item.lot_number}
        </span>
      </div>

      {/* Nội dung */}
      <div className="flex flex-1 flex-col gap-4 p-4 pt-5">
        <div className="flex flex-col gap-2">
          <span className={`text-[11px] font-medium uppercase leading-5 tracking-[0.12em] ${ended ? 'text-(--nx-text-subtle)' : 'text-(--nx-primary)'}`}>
            {item.category_name}
          </span>
          <h3 className="line-clamp-2 min-h-12 font-display text-lg leading-6 text-(--nx-text)" title={item.product_name}>
            <Link to={lotUrl} className="transition hover:text-(--nx-primary)">
              {item.product_name}
            </Link>
          </h3>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 rounded-lg bg-(--nx-neutral)/70 px-3 py-3">
          <div className="min-w-0">
            <div className="text-xs text-(--nx-text-subtle)">{priceLabel}</div>
            <div className={`truncate font-display text-2xl leading-8 tabular-nums ${live ? 'text-(--nx-primary)' : 'text-(--nx-text)'}`}>
              {formatUsd(price)}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[11px] text-(--nx-text-subtle)">{sideLabel}</div>
            <div className="text-xs font-semibold text-(--nx-text)">{sideValue}</div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          {timeEl}
          <span className="truncate text-(--nx-text-faint)">{timeSide}</span>
        </div>

        {live ? (
          <button
            onClick={onBid}
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-(--nx-primary) text-sm font-medium text-(--nx-on-primary) shadow-md shadow-(--nx-primary)/10 transition hover:bg-(--nx-secondary)"
          >
            <Icon name="gavel" className="text-base" /> Place Bid
          </button>
        ) : upcoming ? (
          <button
            onClick={onBid}
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-(--nx-surface-high)/60 text-sm font-medium text-(--nx-primary) transition hover:bg-(--nx-surface-high)"
          >
            <Icon name="person_add" className="text-base" /> Register to Bid
          </button>
        ) : (
          <button
            onClick={onArchive}
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-(--nx-surface-high)/60 text-sm font-medium text-(--nx-text-muted) transition hover:bg-(--nx-surface-high) hover:text-(--nx-text)"
          >
            <Icon name="visibility" className="text-base" /> View Lot Archive
          </button>
        )}
      </div>
    </article>
  )
}

export function LiveAuctionCardSkeleton() {
  return (
    <div className="flex animate-pulse flex-col overflow-hidden rounded-xl bg-(--nx-surface) ring-1 ring-white/5">
      <div className="h-52 bg-(--nx-surface-high)/60" />
      <div className="flex flex-col gap-3 p-4">
        <div className="h-3 w-1/2 rounded bg-(--nx-surface-high)" />
        <div className="h-5 w-4/5 rounded bg-(--nx-surface-high)" />
        <div className="h-16 rounded-lg bg-(--nx-neutral)/70" />
        <div className="h-3 rounded bg-(--nx-surface-high)" />
        <div className="h-10 rounded-md bg-(--nx-surface-high)" />
      </div>
    </div>
  )
}
