import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { categoryArt, sortByDesignOrder } from '../../components/guest/lunaHomeData'
import { LunaSection, PageHero, SliceState } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { liveAuctionService } from '../../services/liveAuctionService'
import { productService } from '../../services/productService'
import { formatCount } from '../../utils/format'
import type { Category } from '../../types/liveAuction'

export interface CategoryCounts {
  /** Phiên đang diễn ra + sắp diễn ra */
  auctions: number
  /** null = API Mua trên sàn chưa sẵn sàng */
  products: number | null
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase()

/**
 * Danh mục + số lượng theo từng danh mục.
 * - Đấu giá: GET /auction/auction_tabs?category_id=… (đếm chính xác, không giới hạn trang).
 * - Mua trên sàn: GET /product/product_list?size=1 lấy total. Hỏi thử 1 lần trước; API chưa có thì bỏ qua 15 request còn lại.
 */
async function loadCategoriesWithCounts() {
  const [cats, tabs, probe] = await Promise.all([
    liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)),
    liveAuctionService.tabCounts().catch(() => null),
    productService.list({ page: 1, size: 1 }).catch(() => null),
  ])
  const counts = await Promise.all(
    cats.map(async (c): Promise<CategoryCounts> => {
      const [t, p] = await Promise.all([
        liveAuctionService.tabCounts({ category_id: c.categoryId }).catch(() => null),
        probe ? productService.list({ categoryId: c.categoryId, page: 1, size: 1 }).then((r) => r.total).catch(() => null) : Promise.resolve(null),
      ])
      return { auctions: t ? t.live_now + t.upcoming : 0, products: p }
    }),
  )
  return {
    categories: cats,
    counts: Object.fromEntries(cats.map((c, i) => [c.categoryId, counts[i]])) as Record<string, CategoryCounts>,
    liveTotal: tabs?.live_now ?? null,
    productTotal: probe?.total ?? null,
  }
}

function CategoryTile({ c, index, counts }: { c: Category; index: number; counts?: CategoryCounts }) {
  const art = categoryArt(c.categoryName)
  return (
    <Link
      to={`/danh-muc/${encodeURIComponent(c.categoryId)}`}
      className="group relative flex h-64 flex-col justify-end overflow-hidden rounded-luna border border-luna-line bg-luna-elevated shadow-xl transition-colors duration-300 hover:border-luna-primary"
    >
      <img src={art.img} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-110" />
      <div className="absolute inset-0 bg-linear-to-t from-luna-bg via-luna-surface/50 to-transparent" />
      <span className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full border border-luna-line bg-luna-surface/70 text-luna-body backdrop-blur transition-colors group-hover:border-luna-primary group-hover:text-luna-primary" aria-hidden="true">
        <Icon name="arrow_forward" className="text-lg transition-transform motion-safe:group-hover:translate-x-0.5" />
      </span>
      <div className="relative p-5">
        <span className="luna-num text-[11px] uppercase tracking-wider text-luna-primary">{String(index + 1).padStart(2, '0')} / {art.tag}</span>
        <h2 className="mt-1 text-2xl font-bold text-luna-text transition-colors group-hover:text-luna-primary">{c.categoryName}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-luna-body">
          <span><strong className="luna-num text-luna-text">{counts?.products == null ? '—' : formatCount(counts.products)}</strong> Mua trên sàn</span>
          <span aria-hidden="true">•</span>
          <span><strong className="luna-num text-luna-text">{counts ? formatCount(counts.auctions) : '—'}</strong> Đấu giá</span>
        </p>
      </div>
    </Link>
  )
}

export function CategoriesPage() {
  const data = useAsync(loadCategoriesWithCounts, 'categories')
  const [query, setQuery] = useState('')
  const list = (data.data?.categories ?? []).filter((c) => fold(c.categoryName).includes(fold(query.trim())))
  const grid = 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3'

  return (
    <LunaLayout title="Danh mục">
      <PageHero
        eyebrow={`${data.data?.categories.length ?? 15} ngành hàng`}
        title="DANH MỤC"
        desc="Luna Cyana áp dụng đúng 15 danh mục cố định. Mỗi danh mục gồm cả sản phẩm mua trên sàn và phiên đấu giá."
      >
        <p className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-luna-line bg-luna-card/80 px-5 py-2 text-xs text-luna-body">
          <span className="flex items-center gap-1"><Icon name="verified" className="text-base text-luna-primary" />Tổng cộng {data.data?.categories.length ?? '—'} danh mục tuyển chọn</span>
          <span aria-hidden="true">•</span>
          <span><strong className="luna-num text-luna-text">{data.data?.productTotal == null ? '—' : formatCount(data.data.productTotal)}</strong> sản phẩm Mua trên sàn</span>
          <span aria-hidden="true">•</span>
          <span><strong className="luna-num text-luna-text">{data.data?.liveTotal == null ? '—' : formatCount(data.data.liveTotal)}</strong> phiên đấu giá đang diễn ra</span>
        </p>
      </PageHero>

      <LunaSection className="pt-8!">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-sm">
            <label htmlFor="category-search" className="sr-only">Tìm kiếm danh mục</label>
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            <input
              id="category-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm kiếm danh mục nhanh..."
              className="w-full rounded-luna-sm border border-luna-line bg-luna-input py-2.5 pl-10 pr-4 text-sm text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none"
            />
          </div>
          <span className="flex items-center gap-1.5 text-xs text-luna-body">
            <Icon name="auto_awesome" className="text-base text-luna-primary" />Định chuẩn bảo chứng độc lập & định giá ngân khố
          </span>
        </div>

        <SliceState
          loading={data.loading}
          error={data.error}
          empty={!data.loading && list.length === 0}
          emptyText={query ? `Không có danh mục nào khớp “${query}”.` : 'Chưa có danh mục nào.'}
          skeletons={6}
          skeletonCls="h-64"
          gridCls={grid}
        />
        {list.length > 0 && (
          <div className={grid}>
            {list.map((c) => (
              <CategoryTile
                key={c.categoryId}
                c={c}
                index={(data.data?.categories ?? []).indexOf(c)}
                counts={data.data?.counts[c.categoryId]}
              />
            ))}
          </div>
        )}

        <div className="relative mt-4 overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/70 p-6 shadow-2xl sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_0%_0%,rgb(116_220_229/0.16),transparent_60%)]" aria-hidden="true" />
          <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">
                <Icon name="shield_lock" className="text-base" />Bảo chứng độc tôn Luna Cyana
              </span>
              <h3 className="text-2xl font-bold text-luna-text">Kiểm duyệt trước khi bán & giữ tiền 7 ngày</h3>
              <p className="text-sm text-luna-body">
                Mọi sản phẩm trong cả 15 danh mục đều được bộ phận kiểm duyệt duyệt nội dung trước khi bán hoặc ký gửi. Hàng ký gửi Premium được nhân viên kho nhận, chụp ảnh và kiểm tra trước khi mở phiên.
              </p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-3">
              {[
                ['verified_user', 'Luna Vault', 'Bảo quản chuẩn kho báu'],
                ['account_balance_wallet', 'Giữ tiền 7 ngày', 'Giải ngân sau hạn trả hàng'],
                ['support_agent', 'Concierge 24/7', 'Cố vấn riêng từng phiên'],
              ].map(([icon, t, d]) => (
                <li key={t} className="flex items-center gap-3 rounded-luna-sm border border-luna-line bg-luna-card/80 p-3">
                  <Icon name={icon} className="text-2xl text-luna-primary" />
                  <span>
                    <span className="block text-sm font-semibold text-luna-text">{t}</span>
                    <span className="block text-[11px] text-luna-body">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </LunaSection>
    </LunaLayout>
  )
}
