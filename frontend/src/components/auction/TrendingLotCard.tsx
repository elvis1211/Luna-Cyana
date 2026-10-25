import { formatVnd, pad2 } from '../../utils/format'
import { labelCls, btnPrimary } from '../../utils/styles'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import { Remaining } from './Remaining'
import type { LiveAuctionItem } from '../../types/liveAuction'

/** Thẻ lot ở khối Trending Lots; rank = thứ hạng (1 = thịnh hành nhất) */
export function TrendingLotCard({ item, rank, onEnter }: { item: LiveAuctionItem; rank: number; onEnter: () => void }) {
  return (
    <article className="flex flex-col justify-between rounded-sm bg-stone-900 p-5 shadow-md">
      <div className="flex flex-col gap-4">
        <div className="relative flex h-52 items-end overflow-hidden rounded-xs bg-linear-to-br from-stone-800 to-stone-950">
          <ProductImage src={item.image_url} alt={item.product_name} />
          <span className="absolute left-2 top-2 flex items-center gap-1 rounded-xs bg-stone-950/90 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-amber-300 backdrop-blur-sm">
            <Icon name="local_fire_department" className="text-sm" />#{pad2(rank)} TRENDING
          </span>
          <span className="relative m-2 ml-auto rounded-xs bg-stone-950/90 px-2.5 py-1 text-xs text-stone-200 backdrop-blur-sm">
            <Remaining endTime={item.end_time} />
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-300">
            LOT {item.lot_number} • {item.category_name}
          </span>
          <h3 className="line-clamp-2 font-display text-xl font-medium leading-8 text-stone-200">{item.product_name}</h3>
        </div>
        <div className="flex items-end justify-between rounded-xs bg-stone-900 p-2">
          <div>
            <div className={labelCls}>CURRENT HAMMER</div>
            <div className="text-base font-semibold text-amber-300">{formatVnd(item.current_price)}</div>
          </div>
          <span className="flex items-center gap-1 text-xs text-stone-300">
            <Icon name="gavel" className="text-sm text-amber-300" />
            {item.bid_count} {item.bid_count === 1 ? 'bid' : 'bids'}
          </span>
        </div>
      </div>
      <button onClick={onEnter} className={`mt-8 ${btnPrimary}`}>
        ENTER AUCTION ROOM
        <Icon name="arrow_forward" className="text-sm" />
      </button>
    </article>
  )
}
