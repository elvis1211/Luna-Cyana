import { formatUsd } from '../../utils/format'
import { CLOSING_MS, dhm, hms, shortUsd } from '../../utils/liveAuction'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import type { LiveAuctionItem } from '../../types/liveAuction'

const FILLED = "[font-variation-settings:'FILL'_1]"
const pill = 'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] backdrop-blur-sm'

function StatusBadge({ item, closing }: { item: LiveAuctionItem; closing: boolean }) {
  if (item.status === 'ACTIVE' && closing)
    return (
      <span className={`${pill} bg-red-950/80 text-red-300`}>
        <span className="size-1.5 animate-pulse rounded-full bg-red-400" /> Closing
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
      <span className={`${pill} bg-black/70 text-amber-400`}>
        <span className="size-1.5 rounded-full bg-amber-400" /> Upcoming
      </span>
    )
  return <span className={`${pill} bg-stone-800/90 text-stone-400`}>Ended</span>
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
    const tone = closing ? 'font-semibold text-red-300' : extended ? 'font-semibold text-amber-400' : 'text-stone-400'
    const icon = closing ? 'local_fire_department' : extended ? 'timer' : 'schedule'
    timeEl = (
      <span className={`flex items-center gap-1 ${tone}`}>
        <Icon name={icon} className="text-sm" />
        {left > 0 ? `Ends in ${hms(left)}` : 'Closing…'}
      </span>
    )
  } else if (upcoming) {
    timeEl = (
      <span className="flex items-center gap-1 text-amber-400">
        <Icon name="calendar_month" className="text-sm" />
        {left > 0 ? `Starts in ${dhm(left)}` : 'Opening…'}
      </span>
    )
  } else {
    timeEl = (
      <span className="flex items-center gap-1 text-stone-400">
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
      className={`group flex overflow-hidden rounded-xl bg-stone-900 ring-1 ring-white/5 transition hover:ring-amber-400/30 ${list ? 'flex-col sm:flex-row' : 'flex-col'}`}
    >
      {/* Ảnh + nhãn */}
      <div className={`relative shrink-0 overflow-hidden bg-linear-to-br from-stone-800 to-stone-950 ${list ? 'h-52 sm:h-auto sm:w-72' : 'h-52'}`}>
        <div className={`absolute inset-0 transition duration-500 group-hover:scale-105 ${ended ? 'opacity-70 grayscale-[35%]' : ''}`}>
          <ProductImage src={item.image_url} alt={item.product_name} />
        </div>
        <div className={`pointer-events-none absolute inset-0 ${list ? 'bg-linear-to-t from-stone-900/70 to-transparent' : 'bg-linear-to-t from-stone-900 via-stone-900/10 to-transparent'}`} />

        <div className="absolute inset-x-3 top-3 flex items-start gap-2">
          <StatusBadge item={item} closing={closing} />
          {extended && (
            <span className={`${pill} bg-amber-400/90 text-yellow-950 tracking-[0.08em]`}>
              <Icon name="timer" className="text-xs" /> Extended +{item.extended_minutes}m
            </span>
          )}
          <button
            onClick={onToggleWatch}
            aria-label={watchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
            aria-pressed={watchlisted}
            className={`ml-auto grid size-8 shrink-0 place-items-center rounded-full backdrop-blur-sm transition ${
              watchlisted ? 'bg-amber-400 text-yellow-950' : 'bg-black/60 text-stone-200 hover:text-amber-400'
            }`}
          >
            <Icon name="bookmark" className={`text-lg ${watchlisted ? FILLED : ''}`} />
          </button>
        </div>

        <span className="absolute bottom-3 left-3 rounded bg-black/60 px-2 py-0.5 font-display text-[10px] tracking-wide text-stone-300 backdrop-blur-sm">
          LOT #{item.lot_number}
        </span>
      </div>

      {/* Nội dung */}
      <div className="flex flex-1 flex-col gap-4 p-4 pt-5">
        <div className="flex flex-col gap-2">
          <span className={`text-[11px] font-semibold uppercase leading-5 tracking-[0.2em] ${ended ? 'text-stone-400' : 'text-amber-400'}`}>
            {item.category_name}
          </span>
          <h3 className="line-clamp-2 min-h-12 font-display text-lg leading-6 text-stone-100" title={item.product_name}>
            {item.product_name}
          </h3>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 rounded-lg bg-neutral-950/70 px-3 py-3">
          <div className="min-w-0">
            <div className="text-xs text-stone-400">{priceLabel}</div>
            <div className={`truncate font-display text-2xl leading-8 ${live ? 'text-amber-400' : 'text-stone-100'}`}>
              {formatUsd(price)}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[11px] text-stone-400">{sideLabel}</div>
            <div className="text-xs font-bold text-stone-200">{sideValue}</div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          {timeEl}
          <span className="truncate text-stone-500">{timeSide}</span>
        </div>

        {live ? (
          <button
            onClick={onBid}
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-amber-400 text-sm font-semibold text-yellow-950 shadow-md shadow-amber-400/10 transition hover:bg-amber-300"
          >
            <Icon name="gavel" className="text-base" /> Place Bid
          </button>
        ) : upcoming ? (
          <button
            onClick={onBid}
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-stone-800/60 text-sm font-semibold text-amber-400 transition hover:bg-stone-800"
          >
            <Icon name="person_add" className="text-base" /> Register to Bid
          </button>
        ) : (
          <button
            onClick={onArchive}
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-stone-800/60 text-sm font-semibold text-stone-300 transition hover:bg-stone-800 hover:text-stone-100"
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
    <div className="flex animate-pulse flex-col overflow-hidden rounded-xl bg-stone-900 ring-1 ring-white/5">
      <div className="h-52 bg-stone-800/60" />
      <div className="flex flex-col gap-3 p-4">
        <div className="h-3 w-1/2 rounded bg-stone-800" />
        <div className="h-5 w-4/5 rounded bg-stone-800" />
        <div className="h-16 rounded-lg bg-neutral-950/70" />
        <div className="h-3 rounded bg-stone-800" />
        <div className="h-10 rounded-md bg-stone-800" />
      </div>
    </div>
  )
}
