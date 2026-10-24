import { useEffect, useState } from 'react'
import { formatVnd, pad2 } from '../../utils/format'
import { labelCls, btnPrimary } from '../../utils/styles'
import { useCountdown } from '../../hooks/useCountdown'
import { Icon } from '../common/Icon'
import { ProductImage } from '../common/ProductImage'
import type { AuctionDetail } from '../../types/auction'
import type { LiveAuctionItem } from '../../types/liveAuction'

export type FeaturedItem = { auction: AuctionDetail; lot: LiveAuctionItem }

/** Thời gian tự động chuyển sang sản phẩm kế tiếp (ms) */
const AUTO_SLIDE_MS = 10_000

const arrowCls =
  'absolute top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full border border-amber-300/30 ' +
  'bg-stone-950/80 text-amber-300 shadow-md backdrop-blur-sm transition hover:bg-amber-300 hover:text-yellow-950 ' +
  'focus-visible:outline-2 focus-visible:outline-amber-300 sm:size-9'

/** Carousel các lot đang có giá bid cao nhất: mũi tên 2 bên, chấm chỉ vị trí, tự chuyển sau 10 giây */
export function FeaturedAuction({
  items,
  onJoin,
}: {
  items: FeaturedItem[]
  onJoin: (auctionId: string) => void
}) {
  const count = items.length
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const current = index < count ? index : 0

  // Mỗi lần đổi slide (tự động hoặc bấm tay) timer được đặt lại đủ 10 giây.
  // Rê chuột vào khối này thì tạm dừng để người dùng đọc / bấm nút bid.
  useEffect(() => {
    if (count < 2 || paused) return
    const id = setTimeout(() => setIndex((current + 1) % count), AUTO_SLIDE_MS)
    return () => clearTimeout(id)
  }, [current, paused, count])

  const item = items[current]
  if (!item) return null

  const go = (i: number) => setIndex((i + count) % count)

  return (
    <section id="featured" className="mx-auto w-full max-w-6xl px-6">
      <div
        className="relative overflow-hidden rounded-lg bg-stone-900 p-6 shadow-xl sm:p-10"
        // Chỉ pause với chuột thật; trên cảm ứng "hover" bị kẹt sẽ làm carousel dừng mãi
        onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPaused(false)}
      >
        <div className="pointer-events-none absolute inset-0 bg-linear-65 from-amber-300/20 via-amber-300/0 to-amber-300/10 opacity-75" />

        {count > 1 && (
          <>
            <button type="button" aria-label="Previous auction" onClick={() => go(current - 1)} className={`${arrowCls} left-1`}>
              <Icon name="chevron_left" className="text-xl" />
            </button>
            <button type="button" aria-label="Next auction" onClick={() => go(current + 1)} className={`${arrowCls} right-1`}>
              <Icon name="chevron_right" className="text-xl" />
            </button>
          </>
        )}

        {/* key = auction_id: đổi slide thì remount để đồng hồ đếm ngược + hiệu ứng chạy lại */}
        <FeaturedSlide key={item.auction.auction_id} data={item} onJoin={() => onJoin(item.auction.auction_id)} />

        {count > 1 && (
          <div className="absolute inset-x-0 bottom-2 z-10 flex justify-center gap-1.5 sm:bottom-3">
            {items.map((it, i) => (
              <button
                key={it.auction.auction_id}
                type="button"
                aria-label={`Show auction ${i + 1} of ${count}`}
                aria-current={i === current}
                onClick={() => go(i)}
                className="group p-1"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    i === current ? 'w-6 bg-amber-300' : 'w-2 bg-stone-600 group-hover:bg-stone-400'
                  }`}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

function FeaturedSlide({ data, onJoin }: { data: FeaturedItem; onJoin: () => void }) {
  const { auction, lot } = data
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
    <div className="relative grid animate-slide-in gap-10 lg:grid-cols-2">
      <div className="relative flex min-h-80 flex-col justify-between overflow-hidden rounded-sm bg-stone-950">
        <div className="absolute inset-0 bg-linear-to-br from-zinc-100/90 via-zinc-300/40 to-stone-950" />
        <ProductImage src={lot.image_url} alt={lot.product_name} />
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
        {/* min-h 2 dòng + line-clamp: tên dài/ngắn khác nhau không làm khối nhảy chiều cao khi đổi slide */}
        <h1 className="line-clamp-2 min-h-[2.5em] font-display text-4xl font-normal leading-[1.25] text-stone-200">
          {lot.product_name}
        </h1>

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
  )
}
