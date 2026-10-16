import { formatVnd, pad2 } from '../../utils/format'
import { labelCls, btnPrimary } from '../../utils/styles'
import { useCountdown } from '../../hooks/useCountdown'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import type { AuctionDetail } from '../../types/auction'
import type { Product } from '../../types/product'

export function FeaturedAuction({
  data,
  onJoin,
}: {
  data: { auction: AuctionDetail; product?: Product }
  onJoin: () => void
}) {
  const { auction, product } = data
  const c = useCountdown(auction.end_time)
  const live = auction.status === 'ACTIVE'
  const nextBid = auction.current_price + auction.bid_increment
  const unit = (v: number | undefined, label: string, accent = false) => (
    <div className="flex flex-col">
      <span className={`font-display text-4xl leading-12 ${accent ? 'font-medium text-amber-300' : 'text-stone-200'}`}>
        {pad2(v ?? 0)}
      </span>
      <span className={labelCls}>{label}</span>
    </div>
  )

  return (
    <section id="featured" className="mx-auto w-full max-w-6xl px-6">
      <div className="relative overflow-hidden rounded-lg bg-stone-900 p-6 shadow-xl sm:p-10">
        <div className="pointer-events-none absolute inset-0 bg-linear-65 from-amber-300/20 via-amber-300/0 to-amber-300/10 opacity-75" />
        <div className="relative grid gap-10 lg:grid-cols-2">
          <div className="relative flex min-h-80 flex-col justify-between overflow-hidden rounded-sm bg-stone-950">
            <div className="absolute inset-0 bg-linear-to-br from-zinc-100/90 via-zinc-300/40 to-stone-950" />
            <ProductImage src={product?.imageUrl} alt={product?.productName} />
            <div className="relative flex items-center justify-between gap-2 p-4">
              <span className="flex items-center gap-1 rounded-xs bg-stone-950/90 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-red-300 backdrop-blur-sm">
                <span className="size-2 rounded-full bg-red-300" />
                {live ? 'LIVE BIDDING ACTIVE' : auction.status}
              </span>
              <span className="rounded-xs bg-stone-950/90 px-2 py-1 text-xs font-semibold uppercase tracking-wider text-stone-300 backdrop-blur-sm">
                GENEVA SALEROOM <span className="text-amber-300">• Hall A</span>
              </span>
            </div>
            <div className="relative m-4 flex items-center gap-4 rounded-xs bg-stone-900/95 p-4 backdrop-blur-sm">
              <Icon name="graphic_eq" className="text-amber-300" />
              <div className="flex flex-col">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-300">AUDIO STREAM ACTIVE</span>
                <span className="text-xs text-stone-200">Auction #{auction.auction_id}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <span className="w-fit rounded-xs bg-amber-300/10 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-amber-300">
              FEATURED LIVE AUCTION • {auction.auction_id}
            </span>
            <h1 className="font-display text-4xl font-normal leading-[1.25] text-stone-200">
              {product?.productName ?? auction.product_id}
            </h1>
            {product?.description && <p className="text-sm leading-6 text-stone-300">{product.description}</p>}

            <div className="rounded-xs bg-stone-900 p-4 shadow-inner">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-red-300">
                  <span className="size-1.5 rounded-full bg-red-300" /> CLOSING IMMINENT
                </span>
                <span className="text-xs text-stone-300">Lot closes when time runs out</span>
              </div>
              <div className="mt-2 flex items-start gap-5">
                {unit(c?.h, 'HOURS')}
                <span className="pt-6 font-display text-stone-300">:</span>
                {unit(c?.m, 'MINUTES')}
                <span className="pt-6 font-display text-stone-300">:</span>
                {unit(c?.s, 'SECONDS', true)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-xs bg-stone-900 p-4">
              <div className="col-span-2">
                <div className={labelCls}>CURRENT HIGHEST BID</div>
                <div className="font-display text-3xl font-semibold leading-9 text-amber-300">
                  {formatVnd(auction.current_price)}
                </div>
              </div>
              <div>
                <div className={labelCls}>STARTING BID</div>
                <div className="font-display text-xl text-stone-200">{formatVnd(auction.starting_price)}</div>
              </div>
              <div>
                <div className={labelCls}>STANDARD INCREMENT</div>
                <div className="text-base text-stone-200">{formatVnd(auction.bid_increment)}</div>
              </div>
            </div>

            <button onClick={onJoin} className={btnPrimary}>
              <Icon name="gavel" className="text-base" />
              JOIN AUCTION &amp; BID LIVE ({formatVnd(nextBid)} NEXT)
            </button>
            <div className="flex items-center justify-between text-xs text-stone-300">
              <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                <Icon name="verified" className="text-sm" /> VIEW PROVENANCE &amp; CONDITION REPORT
              </span>
              <span className="flex items-center gap-1">
                <Icon name="shield" className="text-sm text-amber-300" /> Bank Guaranteed
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
