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
  'absolute top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full border border-luna-primary/30 ' +
  'bg-luna-surface/80 text-luna-primary shadow-md backdrop-blur-sm transition hover:bg-luna-primary hover:text-luna-on-primary ' +
  'focus-visible:outline-2 focus-visible:outline-luna-primary sm:size-9'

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
        className="relative overflow-hidden rounded-lg bg-luna-card p-6 shadow-xl sm:p-10"
        // Chỉ pause với chuột thật; trên cảm ứng "hover" bị kẹt sẽ làm carousel dừng mãi
        onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPaused(false)}
      >
        <div className="pointer-events-none absolute inset-0 bg-linear-65 from-luna-primary/20 via-luna-primary/0 to-luna-primary/10 opacity-75" />

        {count > 1 && (
          <>
            <button type="button" aria-label="Phiên trước" onClick={() => go(current - 1)} className={`${arrowCls} left-1`}>
              <Icon name="chevron_left" className="text-xl" />
            </button>
            <button type="button" aria-label="Phiên sau" onClick={() => go(current + 1)} className={`${arrowCls} right-1`}>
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
                aria-label={`Xem phiên ${i + 1}/${count}`}
                aria-current={i === current}
                onClick={() => go(i)}
                className="group p-1"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    i === current ? 'w-6 bg-luna-primary' : 'w-2 bg-luna-line group-hover:bg-luna-muted'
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
      <span className={`font-display text-4xl leading-12 ${accent ? 'font-medium text-luna-primary' : 'text-luna-text'}`}>
        {pad2(v ?? 0)}
      </span>
      <span className={labelCls}>{label}</span>
    </div>
  )

  return (
    <div className="relative grid animate-slide-in gap-10 lg:grid-cols-2">
      <div className="relative flex min-h-80 flex-col justify-between overflow-hidden rounded-sm bg-luna-surface">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgb(116_220_229/0.3),transparent_70%)]" />
        <ProductImage src={lot.image_url} alt={lot.product_name} />
        <div className="relative flex items-center justify-between gap-2 p-4">
          <span className="nx-tag nx-tag-rust">
            <span className="size-2 rounded-full bg-luna-primary-soft" />
            {live ? 'ĐANG ĐẤU GIÁ' : auction.status}
          </span>
          <span className="nx-tag nx-tag-ink">
            GENEVA SALEROOM <span className="text-luna-primary">• Hall A</span>
          </span>
        </div>
        <div className="relative m-4 flex items-center gap-4 rounded-xs bg-luna-card/95 p-4 backdrop-blur-sm">
          <Icon name="graphic_eq" className="text-luna-primary" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold uppercase tracking-wider text-luna-body">TRỰC TIẾP</span>
            <span className="text-xs text-luna-text">Auction #{auction.auction_id}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <span className="nx-tag w-fit">
          FEATURED LIVE AUCTION • {auction.auction_id}
        </span>
        {/* min-h 2 dòng + line-clamp: tên dài/ngắn khác nhau không làm khối nhảy chiều cao khi đổi slide */}
        <h1 className="nx-title line-clamp-2 min-h-[2.5em] text-4xl text-luna-text">
          {lot.product_name}
        </h1>

        <div className="rounded-xs bg-luna-card p-4 shadow-inner">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-luna-danger">
              <span className="size-1.5 rounded-full bg-luna-danger" /> CLOSING IMMINENT
            </span>
            <span className="text-xs text-luna-body">Phiên đóng khi hết giờ</span>
          </div>
          <div className="mt-2 flex items-start gap-5">
            {unit(c?.h, 'HOURS')}
            <span className="pt-6 font-display text-luna-body">:</span>
            {unit(c?.m, 'MINUTES')}
            <span className="pt-6 font-display text-luna-body">:</span>
            {unit(c?.s, 'SECONDS', true)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-xs bg-luna-card p-4">
          <div className="col-span-2">
            <div className={labelCls}>GIÁ CAO NHẤT HIỆN TẠI</div>
            <div className="font-display text-3xl font-semibold leading-9 text-luna-primary">
              {formatVnd(auction.current_price)}
            </div>
          </div>
          <div>
            <div className={labelCls}>GIÁ KHỞI ĐIỂM</div>
            <div className="font-display text-xl text-luna-text">{formatVnd(auction.starting_price)}</div>
          </div>
          <div>
            <div className={labelCls}>BƯỚC GIÁ</div>
            <div className="text-base text-luna-text">{formatVnd(auction.bid_increment)}</div>
          </div>
        </div>

        <button onClick={onJoin} className={btnPrimary}>
          <Icon name="gavel" className="text-base" />
          JOIN AUCTION &amp; BID LIVE ({formatVnd(nextBid)} NEXT)
        </button>
        <div className="flex items-center justify-between text-xs text-luna-body">
          <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider">
            <Icon name="verified" className="text-sm" /> VIEW PROVENANCE &amp; CONDITION REPORT
          </span>
          <span className="flex items-center gap-1">
            <Icon name="shield" className="text-sm text-luna-primary" /> Bank Guaranteed
          </span>
        </div>
      </div>
    </div>
  )
}
