import { formatVnd, pad2 } from '../../utils/format'
import { labelCls, btnPrimary, btnSecondary } from '../../utils/styles'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import { Remaining } from './Remaining'
import type { AuctionCardData } from '../../types/auction'

export function SessionCard({ item, index, onEnter }: { item: AuctionCardData; index: number; onEnter: () => void }) {
  const { auction, product } = item
  const live = auction.status === 'ACTIVE'
  const upcoming = auction.status === 'SCHEDULED'
  return (
    <article className="flex flex-col justify-between rounded-sm bg-stone-900 p-6 shadow-md">
      <div className="flex flex-col gap-4">
        <div className="relative flex h-56 items-end overflow-hidden rounded-xs bg-linear-to-br from-stone-800 to-stone-950">
          <ProductImage src={product?.imageUrl} alt={product?.productName} />
          <span
            className={`absolute left-2 top-2 flex items-center gap-1 rounded-xs bg-stone-950/90 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-sm ${live ? 'text-red-300' : 'text-stone-300'}`}
          >
            {live && <span className="size-1.5 rounded-full bg-red-300" />}
            {live ? 'LIVE' : upcoming ? 'UPCOMING' : auction.status}
          </span>
          <span className="relative m-2 ml-auto rounded-xs bg-stone-950/90 px-2.5 py-1 text-xs text-stone-200 backdrop-blur-sm">
            {live ? <Remaining endTime={auction.end_time} /> : `Ends ${new Date(auction.end_time).toLocaleDateString()}`}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-300">
            SESSION {pad2(index + 1)} • {auction.auction_id}
          </span>
          <h3 className="font-display text-xl font-medium leading-8 text-stone-200">
            {product?.productName ?? auction.product_id}
          </h3>
        </div>
        <div className="rounded-xs bg-stone-900 p-2">
          <div className={labelCls}>{live ? 'CURRENT HAMMER' : 'OPENING PRICE'}</div>
          <div className="text-base font-semibold text-amber-300">{formatVnd(auction.current_price)}</div>
        </div>
      </div>
      <button onClick={onEnter} className={`mt-10 ${live ? btnPrimary : btnSecondary}`}>
        {live ? 'ENTER AUCTION ROOM' : 'REGISTER TO BID'}
        <Icon name={live ? 'arrow_forward' : 'assignment_ind'} className="text-sm" />
      </button>
    </article>
  )
}
