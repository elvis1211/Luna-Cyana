import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import type { LiveAuctionItem } from '../../types/liveAuction'
import type { Product } from '../../types/product'
import { categoryArt } from './lunaHomeData'
import { auctionHref, conditionText, depositFor, hmsLeft, lotCode, money, productHref, startText } from './lunaFormat'
import { FavoriteLink, LotCode, StatusPill } from './LunaUi'

const pad = (n: number) => String(n).padStart(2, '0')

/** Ảnh có ảnh dự phòng: thiếu ảnh hoặc ảnh lỗi thì dùng ảnh minh hoạ của danh mục. */
export function FallbackImg({ src, categoryName, alt, className = '' }: { src: string | null | undefined; categoryName: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  const url = src && !failed ? src : categoryArt(categoryName).img
  return <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} className={`size-full object-cover ${className}`} />
}

/** "1d 04:12:09" hoặc "04:12:09" */
function clock(endIso: string, now: number) {
  const t = hmsLeft(endIso, now)
  const d = Math.floor(t.h / 24)
  const hms = `${pad(t.h % 24)}:${pad(t.m)}:${pad(t.s)}`
  return { text: d > 0 ? `${d}n ${hms}` : hms, minutes: t.h * 60 + t.m, done: t.done }
}

/** Thẻ phiên đấu giá dạng lưới — 3 trạng thái ACTIVE / SCHEDULED / ENDED như thiết kế trang Đấu giá. */
export function AuctionCard({ lot, now, href, watch }: {
  lot: LiveAuctionItem
  now: number
  /** Mặc định trang chi tiết khách; buyer truyền /auction/:id */
  href?: string
  /** Buyer đã đăng nhập: nút theo dõi thật (POST/DELETE /watchlist) thay cho link đăng nhập */
  watch?: { active: boolean; onToggle: () => void }
}) {
  const live = lot.status === 'ACTIVE'
  const upcoming = lot.status === 'SCHEDULED'
  const ended = lot.status === 'ENDED' || lot.status === 'CANCELLED'
  const c = clock(live ? lot.end_time : lot.start_time, now)
  const urgent = live && !c.done && c.minutes < 10
  const sold = ended && lot.hammer_price != null
  const hasBids = lot.bid_count > 0

  let bar: { cls: string; icon: string; label: string; value?: string }
  if (urgent) bar = { cls: 'bg-luna-alert-deep/90 text-luna-alert', icon: 'timer', label: 'Khẩn cấp: < 10 phút', value: c.text }
  else if (live) bar = { cls: 'bg-luna-high/90 text-luna-cyan', icon: 'schedule', label: 'Thời gian còn lại', value: c.text }
  else if (upcoming) bar = { cls: 'bg-luna-high/90 text-luna-mist', icon: 'event', label: 'Mở phiên', value: startText(lot.start_time) }
  else if (lot.status === 'CANCELLED') bar = { cls: 'bg-luna-high/90 text-luna-mist', icon: 'block', label: 'Phiên đã huỷ' }
  else if (sold) bar = { cls: 'bg-luna-teal/80 text-luna-ink', icon: 'check_circle', label: 'Phiên kết thúc thành công', value: 'Búa đã gõ' }
  else bar = { cls: 'bg-luna-high/90 text-luna-mist', icon: 'block', label: hasBids ? 'Chưa vượt giá sàn bảo lưu' : 'Không có lượt đặt giá' }

  const priceLabel = sold ? 'Giá chốt búa' : ended ? 'Giá trả cao nhất' : live ? 'Giá hiện tại' : 'Giá khởi điểm'
  const priceValue = sold ? lot.hammer_price : ended ? (hasBids ? lot.current_price : null) : live ? lot.current_price : lot.starting_price

  return (
    <article className={`group flex flex-col overflow-hidden rounded-luna border bg-luna-mid/70 shadow-xl transition-colors duration-300 ${urgent ? 'border-luna-alert/50 hover:border-luna-alert' : 'border-luna-line hover:border-luna-cyan/60'}`}>
      <div className={`flex items-center justify-between gap-2 px-4 py-2 text-[11px] font-bold uppercase tracking-wider ${bar.cls}`}>
        <span className="flex items-center gap-1.5"><Icon name={bar.icon} className="text-base" />{bar.label}</span>
        {bar.value && <span className="luna-num text-sm normal-case tracking-normal" role={live ? 'timer' : undefined}>{bar.value}</span>}
      </div>
      <div className="relative h-56 w-full overflow-hidden bg-luna-low">
        <FallbackImg src={lot.image_url} categoryName={lot.category_name} alt={lot.product_name}
          className={`transition-transform duration-500 motion-safe:group-hover:scale-105 ${ended ? 'opacity-70 grayscale-[.4]' : ''}`} />
        <div className="absolute left-3 top-3"><LotCode>{lotCode(lot)}</LotCode></div>
        <div className="absolute right-3 top-3 flex items-center gap-2">
          {ended ? (
            <span className="rounded-full border border-luna-mist/50 bg-luna-deep/80 px-2.5 py-1 text-[11px] font-semibold text-luna-mist">
              {sold ? 'Đã bán' : lot.status === 'CANCELLED' ? 'Đã huỷ' : 'Không khớp lệnh'}
            </span>
          ) : (
            <StatusPill live={live}>{live ? 'Đang diễn ra' : 'Sắp diễn ra'}</StatusPill>
          )}
          {!ended && (watch ? (
            <button
              type="button"
              onClick={watch.onToggle}
              aria-pressed={watch.active}
              aria-label={watch.active ? `Bỏ theo dõi ${lot.product_name}` : `Theo dõi ${lot.product_name}`}
              className={`flex size-8 items-center justify-center rounded-full bg-luna-deep/70 backdrop-blur transition-colors ${watch.active ? "text-luna-alert" : "text-luna-mist hover:text-luna-alert"}`}
            >
              <Icon name="favorite" className={`text-lg ${watch.active ? "[font-variation-settings:'FILL'_1]" : ""}`} />
            </button>
          ) : <FavoriteLink name={lot.product_name} />)}
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-luna-mist">{lot.category_name} • Mã: {lotCode(lot)}</span>
          <h3 className="mt-0.5 line-clamp-1 text-lg font-semibold text-luna-ink transition-colors group-hover:text-luna-cyan">{lot.product_name}</h3>
          <p className="mt-1 text-xs text-luna-mist">Tình trạng: {conditionText(lot.condition)}</p>
        </div>
        <div className="space-y-1.5 rounded-luna-sm border border-luna-line/50 bg-luna-high/50 p-3 text-xs">
          <div className="flex items-center justify-between gap-2 text-luna-mist">
            <span>{priceLabel}</span>
            <span className={`luna-num text-lg font-bold ${priceValue == null ? 'text-luna-mist' : 'text-luna-cyan'}`}>{money(priceValue)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-luna-line/40 pt-1.5 text-luna-mist">
            <span className="flex items-center gap-1"><Icon name="history" className="text-sm" /> {lot.bid_count} lượt đặt giá</span>
            <span className="luna-num">Tiền cọc: {money(depositFor(lot.starting_price))}{ended ? ' (đã giải toả)' : ''}</span>
          </div>
        </div>
        <Link
          to={href ?? auctionHref(lot.auction_id)}
          className={`flex w-full items-center justify-center gap-2 rounded-luna-sm py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
            live
              ? 'bg-linear-to-r from-luna-cyan to-luna-teal text-luna-deep shadow-[0_0_16px_rgb(116_220_229/0.3)] hover:from-luna-cyan-hi'
              : 'border border-luna-line bg-luna-high text-luna-ink hover:text-luna-cyan'
          }`}
        >
          <Icon name={live ? 'gavel' : ended ? 'receipt_long' : 'visibility'} className="text-base" />
          {live ? 'Đấu giá ngay' : ended ? 'Chi tiết phiên' : 'Xem trước'}
        </Link>
      </div>
    </article>
  )
}

/** Thẻ sản phẩm Mua ngay (giá cố định). */
export function ProductCard({ product, categoryName, href }: { product: Product; categoryName: string; /** Mặc định trang khách; buyer truyền /buyer/mua-ngay/:id */ href?: string }) {
  const stock = product.stockQuantity
  return (
    <article className="group flex flex-col overflow-hidden rounded-luna border border-luna-line bg-luna-low shadow-xl transition-colors duration-300 hover:border-luna-cyan/50">
      <div className="relative h-60 w-full overflow-hidden bg-luna-deep">
        <FallbackImg src={product.imageUrl} categoryName={categoryName} alt={product.productName}
          className="transition-transform duration-500 motion-safe:group-hover:scale-105" />
        <span className="absolute left-3 top-3 rounded-full bg-luna-teal px-3 py-1 text-[11px] font-semibold tracking-wider text-luna-ink">
          MUA NGAY{stock != null ? ` • CÒN ${stock}` : ' - CÓ SẴN'}
        </span>
        <FavoriteLink name={product.productName} className="absolute right-3 top-3" />
      </div>
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-luna-mist">{categoryName}</span>
          <h3 className="mt-0.5 line-clamp-2 text-base font-semibold text-luna-ink transition-colors group-hover:text-luna-cyan">{product.productName}</h3>
        </div>
        <div className="flex items-baseline justify-between gap-2 rounded-luna-sm border border-luna-line/50 bg-luna-high/50 p-3">
          <span className="text-[11px] text-luna-mist">Giá niêm yết:</span>
          <span className="luna-num text-lg font-bold text-luna-cyan">{money(product.price)}</span>
        </div>
        <Link
          to={href ?? productHref(product.productId)}
          className="flex w-full items-center justify-center gap-1.5 rounded-luna-sm border border-luna-cyan/30 bg-luna-high py-2.5 text-xs font-bold uppercase tracking-wider text-luna-cyan transition-colors hover:bg-luna-cyan hover:text-luna-deep"
        >
          <Icon name="visibility" className="text-base" />
          Xem sản phẩm
        </Link>
      </div>
    </article>
  )
}

/** Lưới khung xương khi đang tải thẻ */
export function CardSkeletons({ count, cls = 'h-[30rem]', grid }: { count: number; cls?: string; grid: string }) {
  return (
    <div className={grid} aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`motion-safe:animate-pulse rounded-luna border border-luna-line bg-luna-mid/50 ${cls}`} />
      ))}
    </div>
  )
}
