import { Link } from 'react-router-dom'
import { formatUsd } from '../../utils/format'
import { CLOSING_MS, dhm, hms, shortUsd } from '../../utils/liveAuction'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import type { LiveAuctionItem } from '../../types/liveAuction'

const FILLED = "[font-variation-settings:'FILL'_1]"
const pill = 'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium uppercase tracking-[0.12em] backdrop-blur-sm'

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
      <span className={`flex items-center gap-1.5 whitespace-nowrap ${tone}`}>
        <Icon name={icon} className="text-base" />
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
  // Ô thứ hai của khối giá: có nhãn riêng để không bị nén cạnh đồng hồ
  const extraLabel = live ? 'Starting bid' : upcoming ? 'Estimate' : 'Total bids'
  const extraValue = live
    ? formatUsd(item.starting_price)
    : upcoming
      ? item.estimate_low !== null && item.estimate_high !== null
        ? `${shortUsd(item.estimate_low)}–${shortUsd(item.estimate_high)}`
        : '—'
      : String(item.bid_count)

  return (
    <article
      className={`@container group flex overflow-hidden border border-amber-300/20 bg-stone-950/85 shadow-[0_10px_26px_rgb(2_4_10/0.55)] transition-colors hover:border-amber-300/60 ${list ? 'flex-col sm:flex-row' : 'flex-col'}`}
    >
      {/* Ảnh + nhãn */}
      <div className={`relative shrink-0 overflow-hidden bg-linear-to-br from-(--nx-surface-high) to-(--nx-neutral) ${list ? 'h-44 sm:h-auto sm:w-64' : 'h-40'}`}>
        <div className={`absolute inset-0 transition duration-500 group-hover:scale-105 ${ended ? 'opacity-70 grayscale-[35%]' : ''}`}>
          <ProductImage src={item.image_url} alt={item.product_name} />
        </div>
        <div className={`pointer-events-none absolute inset-0 ${list ? 'bg-linear-to-t from-black/50 to-transparent' : 'bg-linear-to-t from-black/50 to-transparent'}`} />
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

        <span className="nx-tag nx-tag-ink absolute bottom-3 left-3">
          LOT #{item.lot_number}
        </span>
      </div>

      {/* Nội dung */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="nx-paper -mx-4 -mt-4 flex flex-col gap-1 px-4 pb-3 pt-3">
          <span className={`font-hand text-base leading-5 ${ended ? 'text-(--nx-text-subtle)' : 'text-(--nx-primary)'}`}>
            {item.category_name}
          </span>
          <h3 className="line-clamp-3 min-h-12 font-display text-xl font-semibold leading-6 text-(--nx-text)" title={item.product_name}>
            <Link to={lotUrl} className="transition hover:text-(--nx-primary)">
              {item.product_name}
            </Link>
          </h3>
        </div>

        <div className="mt-auto flex flex-col gap-2 px-0 py-1">
          <div>
            <div className="text-xs text-(--nx-text-subtle)">{priceLabel}</div>
            <div
              className={`whitespace-nowrap font-display text-[clamp(1.25rem,8cqw,1.625rem)] leading-8 tabular-nums ${live ? 'text-(--nx-primary)' : 'text-(--nx-text)'}`}
            >
              {formatUsd(price)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-white/5 pt-2">
            <div className="min-w-0">
              <div className="text-xs text-(--nx-text-subtle)">{sideLabel}</div>
              <div className="text-sm font-semibold text-(--nx-text)">{sideValue}</div>
            </div>
            <div className="min-w-0">
              <div className="text-xs text-(--nx-text-subtle)">{extraLabel}</div>
              <div className="whitespace-nowrap text-sm font-semibold tabular-nums text-(--nx-text-muted)">{extraValue}</div>
            </div>
          </div>
        </div>

        <div className="flex items-center text-sm">{timeEl}</div>

        {live ? (
          <button
            onClick={onBid}
            className="nx-gold flex h-9 items-center justify-center gap-2 rounded-md bg-(--nx-primary) text-sm font-medium text-(--nx-on-primary) shadow-md shadow-(--nx-primary)/10 transition hover:bg-(--nx-secondary)"
          >
            <Icon name="gavel" className="text-base" /> Place Bid
          </button>
        ) : upcoming ? (
          <button
            onClick={onBid}
            className="nx-ghost flex h-10 items-center justify-center gap-2"
          >
            <Icon name="person_add" className="text-base" /> Register to Bid
          </button>
        ) : (
          <button
            onClick={onArchive}
            className="nx-ghost flex h-10 items-center justify-center gap-2"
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
      <div className="h-40 bg-(--nx-surface-high)/60" />
      <div className="flex flex-col gap-3 p-4">
        <div className="h-3 w-1/2 rounded bg-(--nx-surface-high)" />
        <div className="h-5 w-4/5 rounded bg-(--nx-surface-high)" />
        <div className="h-24 rounded-lg bg-(--nx-neutral)/70" />
        <div className="h-3 rounded bg-(--nx-surface-high)" />
        <div className="h-10 rounded-md bg-(--nx-surface-high)" />
      </div>
    </div>
  )
}
