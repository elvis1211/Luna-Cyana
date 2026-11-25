import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { useAsync } from '../guest/useAsync'
import { sellerPublicService } from '../../services/sellerPublicService'
import { formatCount } from '../../utils/format'
import { initials, memberFor, ratingText, shopPath } from './shopData'

/**
 * Thanh cửa hàng trên trang chi tiết sản phẩm / phiên đấu giá (kiểu Shopee): ảnh, tên shop, nút Xem shop
 * và các số liệu nhanh. Bấm tên hoặc Xem shop mở trang cửa hàng với toàn bộ hàng người bán đang bán.
 */
export function ShopCard({ sellerId, buyer }: { sellerId?: string | null; buyer: boolean }) {
  const shop = useAsync(
    () => (sellerId ? sellerPublicService.getSellerProfile(sellerId) : Promise.reject(new Error('no seller'))),
    `shop-card-${sellerId ?? ''}`,
  )
  if (!sellerId || shop.error) return null
  const s = shop.data
  const to = shopPath(sellerId, buyer)

  const stats = s
    ? [
        { icon: 'storefront', label: 'Sản phẩm', value: formatCount(s.product_count) },
        { icon: 'gavel', label: 'Phiên đấu giá', value: formatCount(s.auction_count) },
        { icon: 'star', label: 'Đánh giá', value: s.review_count ? `${ratingText(s.rating)} (${formatCount(s.review_count)})` : 'Chưa có' },
        { icon: 'workspace_premium', label: 'Điểm uy tín', value: s.reputation_score != null ? String(s.reputation_score) : '—' },
        { icon: 'local_shipping', label: 'Giao thành công', value: formatCount(s.completed_sales) },
        { icon: 'calendar_month', label: 'Tham gia', value: memberFor(s.member_since) },
      ]
    : []

  return (
    // Co giãn theo khung chứa (container query): cột hẹp trong phòng đấu giá xếp dọc, trang rộng xếp ngang
    <section aria-label="Cửa hàng" className="@container rounded-luna border border-luna-line bg-luna-elevated/60 p-5">
      <div className="flex flex-col gap-5 @3xl:flex-row @3xl:items-center @3xl:gap-8">
      <div className="flex min-w-0 items-center gap-4 @3xl:w-[22rem] @3xl:shrink-0 @3xl:border-r @3xl:border-luna-line @3xl:pr-8">
        <Link to={to} className="shrink-0" aria-label={s ? `Cửa hàng ${s.name}` : 'Cửa hàng'}>
          {s?.avatar_url ? (
            <img src={s.avatar_url} alt="" className="size-16 rounded-full border-2 border-luna-primary/50 object-cover" />
          ) : (
            <span aria-hidden className="grid size-16 place-items-center rounded-full border-2 border-luna-primary/50 bg-luna-surface font-serif text-xl font-bold text-luna-primary">
              {s ? initials(s.name) : ''}
            </span>
          )}
        </Link>
        <div className="flex min-w-0 flex-col gap-2">
          {s ? (
            <Link to={to} className="truncate text-base font-semibold text-luna-text hover:text-luna-primary">{s.name}</Link>
          ) : (
            <span className="h-5 w-40 rounded bg-luna-card motion-safe:animate-pulse" />
          )}
          <Link to={to} className="inline-flex w-fit items-center gap-1.5 rounded-luna-sm border border-luna-primary/60 px-3 py-1.5 text-xs font-semibold text-luna-primary transition-colors hover:bg-luna-primary/10">
            <Icon name="storefront" className="text-base" />Xem shop
          </Link>
        </div>
      </div>
      <dl className="grid flex-1 grid-cols-1 gap-x-6 gap-y-3 @sm:grid-cols-2 @2xl:grid-cols-3">
        {s
          ? stats.map((st) => (
              <div key={st.label} className="flex items-center justify-between gap-3 text-sm">
                <dt className="flex items-center gap-1.5 text-luna-body"><Icon name={st.icon} className="text-base text-luna-muted" />{st.label}</dt>
                <dd className="luna-num font-semibold text-luna-primary">{st.value}</dd>
              </div>
            ))
          : Array.from({ length: 6 }, (_, i) => <span key={i} className="h-5 rounded bg-luna-card motion-safe:animate-pulse" />)}
      </dl>
      </div>
    </section>
  )
}
