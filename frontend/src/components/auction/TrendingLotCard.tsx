import { formatVnd, pad2 } from '../../utils/format'
import { btnPrimary } from '../../utils/styles'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import { Remaining } from './Remaining'
import type { LiveAuctionItem } from '../../types/liveAuction'

/** Thẻ lot ở khối Trending Lots; rank = thứ hạng (1 = thịnh hành nhất) */
export function TrendingLotCard({ item, rank, onEnter }: { item: LiveAuctionItem; rank: number; onEnter: () => void }) {
  return (
    <article className="flex flex-col">
      <div className="nx-paper flex min-h-32 flex-col gap-1 px-5 pb-4 pt-4">
        <span className="font-hand text-base leading-tight text-red-950">
          LOT {item.lot_number} • {item.category_name}
        </span>
        <h3 className="line-clamp-2 font-display text-xl font-semibold leading-snug">{item.product_name}</h3>
      </div>
      <div className="relative flex h-52 items-end overflow-hidden bg-linear-to-br from-stone-800 to-stone-950">
        <ProductImage src={item.image_url} alt={item.product_name} />
        <span className="nx-tag nx-tag-rust absolute left-3 top-3">
          <Icon name="local_fire_department" className="text-sm" />#{pad2(rank)} TRENDING
        </span>
        <span className="nx-tag nx-tag-ink absolute bottom-3 right-3">
          <Remaining endTime={item.end_time} />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-4 border-x border-b border-amber-300/20 bg-stone-950/85 p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs text-stone-400">Current hammer</div>
            <div className="text-lg font-semibold tabular-nums text-amber-300">{formatVnd(item.current_price)}</div>
          </div>
          <span className="flex items-center gap-1 text-xs text-stone-300">
            <Icon name="gavel" className="text-sm text-amber-300" />
            {item.bid_count} {item.bid_count === 1 ? 'bid' : 'bids'}
          </span>
        </div>
        <button onClick={onEnter} className={`mt-auto ${btnPrimary}`}>
          ENTER AUCTION ROOM
          <Icon name="arrow_forward" className="text-sm" />
        </button>
      </div>
    </article>
  )
}
