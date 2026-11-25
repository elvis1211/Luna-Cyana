import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { useNow } from '../../hooks/useNow'
import type { LiveAuctionItem, LotCondition } from '../../types/liveAuction'
import { SHOP_ITEMS, categoryArt } from './lunaHomeData'
import { auctionHref } from './lunaFormat'
import { hmsLeft, lotCode, money, startText, timeLeftText } from './lunaFormat'
import type { Slice } from './useGuestHomeData'
import { FavoriteLink, LotCode, LunaSection, SectionHeading, SliceState, StatusPill } from './LunaUi'
import { PremiumBadge } from './AuctionKind'

const pad = (n: number) => String(n).padStart(2, '0')

const CONDITION_LABEL: Record<LotCondition, string> = {
  EXCELLENT: 'Xuất sắc',
  VERY_GOOD: 'Rất tốt',
  GOOD: 'Tốt',
}

/** Trang chi tiết phiên công khai của khách */
const lotHref = (lot: LiveAuctionItem) => auctionHref(lot.auction_id)

const cardCls =
  'group flex flex-col overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/70 shadow-xl transition-colors duration-300'
const ghostBtn =
  'block w-full rounded-luna-sm border py-2.5 text-center text-xs font-semibold uppercase tracking-wider transition-colors'

/** Ảnh lot; thiếu ảnh hoặc ảnh lỗi thì dùng ảnh minh hoạ của danh mục. */
function LotImage({ lot, className = '' }: { lot: LiveAuctionItem; className?: string }) {
  const [failed, setFailed] = useState(false)
  const src = lot.image_url && !failed ? lot.image_url : categoryArt(lot.category_name).img
  return <img src={src} alt={lot.product_name} loading="lazy" onError={() => setFailed(true)} className={`size-full object-cover ${className}`} />
}

function PriceRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 text-luna-body">
      <span className="flex items-center gap-1">{label}</span>
      {children}
    </div>
  )
}

function estimateText(lot: LiveAuctionItem) {
  return lot.estimate_low != null && lot.estimate_high != null ? `${money(lot.estimate_low)} – ${money(lot.estimate_high)}` : null
}

function FeaturedCard({ lot, now }: { lot: LiveAuctionItem; now: number }) {
  const live = lot.status === 'ACTIVE'
  const hasBids = lot.bid_count > 0
  return (
    <article className={`${cardCls} hover:border-luna-primary/60`}>
      <div className="relative h-60 w-full overflow-hidden bg-luna-card">
        <LotImage lot={lot} className="transition-transform duration-500 motion-safe:group-hover:scale-105" />
        {/* Trên ảnh chỉ giữ nút theo dõi; trạng thái và mã lô ở phần thông tin để không bị ảnh sáng che */}
        <div className="absolute right-3 top-3"><FavoriteLink name={lot.product_name} /></div>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <StatusPill live={live}>{live ? 'Đang diễn ra' : 'Sắp diễn ra'}</StatusPill>
            {lot.service_type === 'PREMIUM' && <PremiumBadge />}
          </div>
          <span className="text-[11px] uppercase tracking-wider text-luna-body">{lot.category_name} • Mã: {lotCode(lot)}</span>
          <h3 className="mt-0.5 line-clamp-1 text-lg font-semibold text-luna-text transition-colors group-hover:text-luna-primary">{lot.product_name}</h3>
        </div>
        <div className="space-y-1.5 rounded-luna-sm border border-luna-line/50 bg-luna-elevated/50 p-3 text-xs">
          <PriceRow label="Giá khởi điểm:"><span className="luna-num text-luna-text">{money(lot.starting_price)}</span></PriceRow>
          <PriceRow label="Giá cao nhất:">
            <span className={`luna-num text-base font-bold ${hasBids ? 'text-luna-primary' : 'text-luna-body'}`}>{hasBids ? money(lot.current_price) : '--'}</span>
          </PriceRow>
          <div className="flex items-center justify-between gap-2 border-t border-luna-line/40 pt-1 text-luna-body">
            {live ? (
              <>
                <span className="flex items-center gap-1"><Icon name="gavel" className="text-sm" /> {lot.bid_count} lượt trả giá</span>
                <span className="flex items-center gap-1 text-luna-primary"><Icon name="timer" className="text-sm" /> {timeLeftText(lot.end_time, now)}</span>
              </>
            ) : (
              <>
                <span className="flex items-center gap-1"><Icon name="event" className="text-sm" /> Mở phiên:</span>
                <span className="font-semibold">{startText(lot.start_time)}</span>
              </>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-luna-body">
            <span>Tình trạng:</span>
            <span className="font-semibold text-luna-primary">{CONDITION_LABEL[lot.condition] ?? lot.condition}</span>
          </div>
        </div>
        <Link to={lotHref(lot)} className={`${ghostBtn} border-luna-primary/30 bg-luna-elevated text-luna-primary hover:bg-luna-primary hover:text-luna-on-primary`}>
          Xem chi tiết
        </Link>
      </div>
    </article>
  )
}

export function LunaFeaturedAuctions({ slice }: { slice: Slice<LiveAuctionItem[]> }) {
  const now = useNow(30_000)
  const grid = 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4'
  const items = slice.data ?? []
  return (
    <LunaSection id="featured-auctions">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <SectionHeading
          eyebrow="Bộ sưu tập tuyển lựa"
          title="PHIÊN ĐẤU GIÁ NỔI BẬT"
          desc="Những tuyệt phẩm đang thu hút sự chú ý của cộng đồng đấu giá."
        />
        <Link to="/dau-gia" className="group inline-flex items-center gap-1 text-sm font-semibold text-luna-primary transition-colors hover:text-luna-primary-soft">
          Xem tất cả phiên
          <Icon name="arrow_forward" className="text-lg transition-transform motion-safe:group-hover:translate-x-1" />
        </Link>
      </div>
      <SliceState
        loading={slice.loading}
        error={slice.error}
        empty={items.length === 0}
        emptyText="Hiện chưa có phiên đấu giá nổi bật nào."
        skeletons={4}
        skeletonCls="h-[30rem]"
        gridCls={grid}
      />
      {items.length > 0 && (
        <div className={grid}>
          {items.map((lot) => <FeaturedCard key={lot.auction_id} lot={lot} now={now} />)}
        </div>
      )}
    </LunaSection>
  )
}

function LiveAuctionCard({ lot, now }: { lot: LiveAuctionItem; now: number }) {
  const t = hmsLeft(lot.end_time, now)
  const hasBids = lot.bid_count > 0
  return (
    <article className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/80 p-6 shadow-2xl">
      <div className="relative h-72 w-full overflow-hidden rounded-luna-sm bg-luna-card sm:h-80">
        <LotImage lot={lot} />

        <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/90 p-3 backdrop-blur-md">
          <span className="flex items-center gap-1 text-xs uppercase tracking-wider text-luna-body">
            <Icon name="timer" className="text-lg text-luna-primary" /> Đếm ngược kết thúc:
          </span>
          <span
            role="timer"
            aria-label={t.done ? 'Đã kết thúc' : `Còn ${t.h} giờ ${t.m} phút ${t.s} giây`}
            className="luna-num rounded-[0.25rem] border border-luna-primary/30 bg-luna-elevated px-3 py-0.5 text-xl font-bold tracking-widest text-luna-primary sm:text-2xl"
          >
            {pad(t.h)}:{pad(t.m)}:{pad(t.s)}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div>
          {/* Trạng thái, mã lô, lượt trả giá đặt ngoài ảnh để không bị ảnh sáng che */}
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-luna-teal px-3 py-1 text-xs font-bold uppercase tracking-wider text-luna-text">
              <span className="size-2 rounded-full bg-luna-primary motion-safe:animate-pulse" aria-hidden="true" /> Đang đấu giá
            </span>
            {lot.service_type === 'PREMIUM' && <PremiumBadge size="md" />}
            <LotCode size="md">{lotCode(lot)}</LotCode>
            <span className="flex items-center gap-1 rounded-full border border-luna-line bg-luna-surface px-3 py-1 text-xs text-luna-primary">
              <Icon name="gavel" className="text-base" /> {lot.bid_count} lượt
            </span>
          </div>
          <span className="luna-num text-xs uppercase tracking-wider text-luna-primary">
            {lot.category_name} • {CONDITION_LABEL[lot.condition] ?? lot.condition}
          </span>
          <h3 className="mt-1 text-2xl font-bold text-luna-text">{lot.product_name}</h3>
          <p className="mt-1 text-sm text-luna-body">Kết thúc lúc {startText(lot.end_time)}.</p>
        </div>
        <dl className="grid grid-cols-2 gap-3 rounded-luna-sm border border-luna-line bg-luna-elevated/60 p-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-luna-body">Giá khởi điểm:</dt>
            <dd className="luna-num text-sm text-luna-text">{money(lot.starting_price)}</dd>
          </div>
          <div>
            <dt className="text-luna-body">Lượt trả giá:</dt>
            <dd className="luna-num text-sm font-bold text-luna-primary">{lot.bid_count} lượt</dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-luna-body">Giá cao nhất hiện tại:</dt>
            <dd className="luna-num text-lg font-bold text-luna-primary">{hasBids ? money(lot.current_price) : '--'}</dd>
          </div>
        </dl>
        <Link
          to={lotHref(lot)}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-luna-primary py-3.5 text-sm font-bold uppercase tracking-wider text-luna-on-primary shadow-[0_0_20px_rgb(116_220_229/0.35)] transition-colors hover:bg-luna-primary-hover"
        >
          <Icon name="gavel" className="text-xl" />
          Tham gia đấu giá
        </Link>
      </div>
    </article>
  )
}

export function LunaLiveAuctions({ slice, liveCount }: { slice: Slice<LiveAuctionItem[]>; liveCount: number | null }) {
  const now = useNow(1000)
  const grid = 'grid grid-cols-1 gap-8 lg:grid-cols-2'
  const items = slice.data ?? []
  return (
    <LunaSection id="active-auctions" tone="abyss" className="[&>div]:gap-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <SectionHeading live eyebrow="Trực tiếp trên toàn cầu" title="ĐANG DIỄN RA" />
        {liveCount != null && (
          <div className="flex items-center gap-2 text-xs text-luna-body">
            <span>Tổng số phiên đang mở:</span>
            <span className="luna-num rounded-[0.25rem] border border-luna-line bg-luna-elevated px-2.5 py-1 text-luna-primary">{liveCount}</span>
          </div>
        )}
      </div>
      <SliceState
        loading={slice.loading}
        error={slice.error}
        empty={items.length === 0}
        emptyText="Hiện không có phiên nào đang diễn ra."
        skeletons={2}
        skeletonCls="h-[38rem]"
        gridCls={grid}
      />
      {items.length > 0 && (
        <div className={grid}>
          {items.map((lot) => <LiveAuctionCard key={lot.auction_id} lot={lot} now={now} />)}
        </div>
      )}
    </LunaSection>
  )
}

export function LunaUpcomingAuctions({ slice }: { slice: Slice<LiveAuctionItem[]> }) {
  const grid = 'grid grid-cols-1 gap-6 md:grid-cols-3'
  const items = slice.data ?? []
  return (
    <LunaSection id="upcoming-auctions">
      <SectionHeading eyebrow="Danh mục tiếp theo" title="SẮP DIỄN RA" desc="Đón chờ những phiên đấu giá đặc biệt sắp được mở." />
      <SliceState
        loading={slice.loading}
        error={slice.error}
        empty={items.length === 0}
        emptyText="Chưa có phiên đấu giá nào sắp mở."
        skeletons={3}
        skeletonCls="h-[29rem]"
        gridCls={grid}
      />
      {items.length > 0 && (
        <div className={grid}>
          {items.map((lot) => {
            const estimate = estimateText(lot)
            return (
              <article key={lot.auction_id} className={`${cardCls} hover:border-luna-body/50`}>
                <div className="relative h-64 w-full overflow-hidden bg-luna-card">
                  <LotImage lot={lot} className="transition-transform duration-500 motion-safe:group-hover:scale-105" />
                  <div className="absolute right-3 top-3"><FavoriteLink name={lot.product_name} /></div>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-luna-line bg-luna-elevated px-2.5 py-1 text-[11px] font-medium text-luna-body">Sắp mở</span>
                      {lot.service_type === 'PREMIUM' && <PremiumBadge />}
                    </div>
                    <span className="text-[11px] uppercase tracking-wider text-luna-body">{lot.category_name} • Mã: {lotCode(lot)}</span>
                    <h3 className="mt-0.5 line-clamp-1 text-lg font-semibold text-luna-text transition-colors group-hover:text-luna-primary">{lot.product_name}</h3>
                  </div>
                  <div className="space-y-2 rounded-luna-sm border border-luna-line/50 bg-luna-elevated/50 p-3 text-xs">
                    <PriceRow label="Giá khởi điểm:"><span className="luna-num text-sm font-semibold text-luna-text">{money(lot.starting_price)}</span></PriceRow>
                    <PriceRow label={<><Icon name="calendar_month" className="text-[15px] text-luna-primary" /> Bắt đầu:</>}>
                      <span className="font-medium text-luna-primary">{startText(lot.start_time)}</span>
                    </PriceRow>
                    <div className="flex items-center justify-between gap-2 border-t border-luna-line/40 pt-1 text-luna-body">
                      {estimate ? (
                        <>
                          <span>Ước tính:</span>
                          <span className="luna-num font-semibold">{estimate}</span>
                        </>
                      ) : (
                        <>
                          <span>Đăng ký trước:</span>
                          <span className="luna-num font-semibold">{lot.pre_registrations} người</span>
                        </>
                      )}
                    </div>
                  </div>
                  <Link to={lotHref(lot)} className={`${ghostBtn} border-luna-line bg-luna-elevated text-luna-text hover:bg-luna-line hover:text-luna-primary`}>
                    Xem trước
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </LunaSection>
  )
}

/** Giá cố định: backend chưa có API sản phẩm công khai cho khách nên vẫn là bộ sưu tập mẫu. */
export function LunaMarketplace() {
  return (
    <LunaSection id="fixed-marketplace" tone="abyss">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <SectionHeading
          eyebrowIcon="verified"
          eyebrow="Giá cố định • Mua trên sàn"
          title="MUA SẮM ĐỘC QUYỀN"
          desc="Sở hữu những sản phẩm được tuyển chọn với mức giá niêm yết rõ ràng."
        />
        <Link to="/mua-tren-san" className="inline-flex items-center gap-1 text-sm font-semibold text-luna-text transition-colors hover:text-luna-primary">
          Khám phá toàn bộ Marketplace
          <Icon name="chevron_right" className="text-lg" />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {SHOP_ITEMS.map((item) => (
          <article key={item.name} className="group flex flex-col overflow-hidden rounded-luna border border-luna-line bg-luna-card shadow-xl transition-colors duration-300 hover:border-luna-primary/50">
            <div className="relative h-60 w-full overflow-hidden bg-luna-surface">
              <img src={item.img} alt={item.name} loading="lazy" className="size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105" />
              <span className="absolute left-3 top-3 rounded-full bg-luna-teal px-3 py-1 text-[11px] font-semibold tracking-wider text-luna-text">
                MUA NGAY - CÓ SẴN
              </span>
              <FavoriteLink name={item.name} className="absolute right-3 top-3" />
            </div>
            <div className="flex flex-1 flex-col justify-between gap-4 p-5">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-luna-body">{item.category}</span>
                <h3 className="mt-0.5 line-clamp-1 text-lg font-semibold text-luna-text transition-colors group-hover:text-luna-primary">{item.name}</h3>
                <p className="mt-1 text-xs text-luna-body">{item.desc}</p>
              </div>
              <div className="rounded-luna-sm border border-luna-line/50 bg-luna-elevated/50 p-3">
                <div className="flex items-baseline gap-2">
                  <span className="luna-num text-xl font-bold text-luna-primary">{item.price}</span>
                  {item.oldPrice && (
                    <span className="luna-num text-xs text-luna-muted line-through">
                      <span className="sr-only">Giá cũ </span>{item.oldPrice}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1 text-[11px] text-luna-body">
                  <Icon name="check_circle" className="text-sm text-luna-primary" />
                  <span>{item.condition}</span>
                </div>
              </div>
              <Link
                to="/mua-tren-san"
                className="flex w-full items-center justify-center gap-1.5 rounded-luna-sm bg-luna-primary py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary shadow-md transition-colors hover:bg-luna-primary-hover"
              >
                <Icon name="shopping_bag" className="text-base" />
                Xem sản phẩm
              </Link>
            </div>
          </article>
        ))}
      </div>
    </LunaSection>
  )
}

function EndingSoonCard({ lot, now }: { lot: LiveAuctionItem; now: number }) {
  const t = hmsLeft(lot.end_time, now)
  const minutesLeft = t.h * 60 + t.m
  const hasBids = lot.bid_count > 0
  return (
    <article className="flex flex-col gap-6 rounded-luna border border-luna-danger/30 bg-luna-elevated/90 p-6 shadow-2xl transition-colors hover:border-luna-danger md:flex-row">
      <div className="h-56 w-full shrink-0 overflow-hidden rounded-luna-sm bg-luna-card md:h-auto md:w-5/12">
        <LotImage lot={lot} />
      </div>
      <div className="flex flex-1 flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="luna-num text-xs uppercase text-luna-primary">LÔ {lotCode(lot)}</span>
            <span className="rounded-full border border-luna-danger bg-luna-danger/20 px-2.5 py-0.5 text-[11px] font-bold text-luna-danger motion-safe:animate-pulse">
              {t.done ? 'Đã kết thúc' : minutesLeft >= 60 ? timeLeftText(lot.end_time, now) : `Chỉ còn ${Math.max(1, minutesLeft)} phút!`}
            </span>
          </div>
          <h3 className="mt-1 text-xl font-bold text-luna-text">{lot.product_name}</h3>
          <p className="mt-1 text-xs text-luna-body">{lot.category_name} • Tình trạng {CONDITION_LABEL[lot.condition] ?? lot.condition}</p>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-luna-sm border border-luna-danger/40 bg-luna-elevated p-3">
          <span className="text-xs uppercase tracking-wider text-luna-body">Đếm ngược:</span>
          <span role="timer" aria-label={t.done ? 'Đã kết thúc' : `Còn ${t.h} giờ ${t.m} phút ${t.s} giây`} className="luna-num flex items-center gap-1 text-lg font-bold tracking-wider text-luna-danger">
            <span className="rounded-[0.25rem] bg-luna-surface px-2 py-0.5">{pad(t.h)}</span>:
            <span className="rounded-[0.25rem] bg-luna-surface px-2 py-0.5">{pad(t.m)}</span>:
            <span className="rounded-[0.25rem] bg-luna-surface px-2 py-0.5">{pad(t.s)}</span>
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          <div>
            <span className="block text-[11px] text-luna-body">{lot.bid_count} lượt trả giá • Giá cao nhất:</span>
            <span className="luna-num text-xl font-bold text-luna-primary">{hasBids ? money(lot.current_price) : '--'}</span>
          </div>
          <Link
            to={lotHref(lot)}
            className="shrink-0 rounded-full bg-luna-danger px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary shadow-lg transition-colors hover:bg-luna-danger/90"
          >
            Tham gia ngay
          </Link>
        </div>
      </div>
    </article>
  )
}

export function LunaEndingSoon({ slice }: { slice: Slice<LiveAuctionItem[]> }) {
  const now = useNow(1000)
  const grid = 'grid grid-cols-1 gap-8 lg:grid-cols-2'
  const items = slice.data ?? []
  return (
    <LunaSection id="ending-soon" className="relative overflow-hidden">
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <span className="mb-2 inline-flex items-center gap-2 rounded-full border border-luna-danger/50 bg-luna-danger-fill/80 px-4 py-1.5 text-luna-danger">
          <Icon name="hourglass_top" className="text-lg motion-safe:animate-spin [animation-duration:3s]" />
          <span className="text-xs font-bold uppercase tracking-wider">Giây phút cuối cùng</span>
        </span>
        <h2 className="text-3xl font-bold text-luna-text sm:text-4xl">NHỮNG PHIÊN ĐẤU GIÁ CUỐI CÙNG</h2>
        <p className="mt-1 text-sm text-luna-body">Cơ hội quyết định trước khi tiếng búa chung cuộc vang lên.</p>
      </div>
      <SliceState
        loading={slice.loading}
        error={slice.error}
        empty={items.length === 0}
        emptyText="Hiện không có phiên nào sắp kết thúc."
        skeletons={2}
        skeletonCls="h-72"
        gridCls={grid}
      />
      {items.length > 0 && (
        <div className={grid}>
          {items.map((lot) => <EndingSoonCard key={lot.auction_id} lot={lot} now={now} />)}
        </div>
      )}
    </LunaSection>
  )
}
