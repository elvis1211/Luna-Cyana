import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { AuctionCard, CardSkeletons, ProductCard } from '../../components/guest/LunaCards'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { CATEGORIES, categoryArt } from '../../components/guest/lunaHomeData'
import { Breadcrumb, EmptyBlock, LunaSection, Pager, SectionHeading } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { useNow } from '../../hooks/useNow'
import { liveAuctionService } from '../../services/liveAuctionService'
import { productService } from '../../services/productService'
import { formatCount } from '../../utils/format'
import type { AuctionSort } from '../../types/liveAuction'

const AUCTION_LIMIT = 6
const PRODUCT_PAGE = 6

const PRICE_RANGES: { key: string; label: string; min?: number; max?: number }[] = [
  { key: '', label: 'Tất cả mức giá' },
  { key: 'duoi-50tr', label: 'Dưới 50 triệu ₫', max: 50_000_000 },
  { key: '50-500tr', label: '50 – 500 triệu ₫', min: 50_000_000, max: 500_000_000 },
  { key: '500tr-1ty', label: '500 triệu – 1 tỷ ₫', min: 500_000_000, max: 1_000_000_000 },
  { key: 'tren-1ty', label: 'Trên 1 tỷ ₫', min: 1_000_000_000 },
]

const SORTS: { key: string; label: string; auction: AuctionSort; product: { sortBy: 'createdAt' | 'price'; order: 'asc' | 'desc' } }[] = [
  { key: '', label: 'Mới nhất & sắp kết thúc', auction: 'ENDING_SOONEST', product: { sortBy: 'createdAt', order: 'desc' } },
  { key: 'gia-giam', label: 'Giá cao → thấp', auction: 'PRICE_DESC', product: { sortBy: 'price', order: 'desc' } },
  { key: 'gia-tang', label: 'Giá thấp → cao', auction: 'PRICE_ASC', product: { sortBy: 'price', order: 'asc' } },
]

type View = 'all' | 'buy' | 'auction'

export function CategoryDetailPage() {
  const { categoryId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const view = (['buy', 'auction'].includes(params.get('xem') ?? '') ? params.get('xem') : 'all') as View
  const keyword = params.get('q') ?? ''
  const range = PRICE_RANGES.find((r) => r.key === (params.get('gia') ?? '')) ?? PRICE_RANGES[0]
  const sort = SORTS.find((s) => s.key === (params.get('sap-xep') ?? '')) ?? SORTS[0]
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const [draft, setDraft] = useState(keyword)
  const now = useNow(1000)

  const update = (patch: Record<string, string | null>, keepPage = false) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!keepPage) next.delete('trang')
    setParams(next, { replace: true })
  }

  const categories = useAsync(() => liveAuctionService.categories().then((r) => r.items), 'cats')
  const category = categories.data?.find((c) => c.categoryId === categoryId)
  const art = categoryArt(category?.categoryName ?? '')
  const index = CATEGORIES.findIndex((c) => c.name === art.name)

  const auctionFilters = {
    category_id: categoryId,
    keyword: keyword || undefined,
    min_price: range.min,
    max_price: range.max,
  }
  const filterKey = JSON.stringify({ categoryId, keyword, r: range.key, s: sort.key })
  const tabs = useAsync(() => liveAuctionService.tabCounts(auctionFilters), filterKey)
  // Phiên đang mở trước; nếu ít hơn giới hạn thì bù phiên sắp mở
  const auctions = useAsync(async () => {
    const live = await liveAuctionService.list({ tab: 'LIVE_NOW', ...auctionFilters, sort: sort.auction, page: 1, page_size: AUCTION_LIMIT })
    if (live.items.length >= AUCTION_LIMIT) return live.items
    const soon = await liveAuctionService.list({ tab: 'UPCOMING', ...auctionFilters, sort: sort.auction === 'ENDING_SOONEST' ? 'NEWLY_LISTED' : sort.auction, page: 1, page_size: AUCTION_LIMIT - live.items.length })
    return [...live.items, ...soon.items]
  }, filterKey)
  // GET /product/product_list — chưa có ở backend: lỗi được coi như "chưa có sản phẩm"
  const products = useAsync(
    () => productService.list({
      categoryId, keyword: keyword || undefined, minPrice: range.min, maxPrice: range.max,
      ...sort.product, page, size: PRODUCT_PAGE,
    }),
    `${filterKey}-p${page}`,
  )

  const auctionCount = tabs.data ? tabs.data.live_now + tabs.data.upcoming : null
  // API Mua trên sàn chưa sẵn sàng (lỗi) thì hiển thị "—" thay vì khẳng định là 0
  const productCount = products.error ? null : products.data?.total ?? null
  const allCount = auctionCount != null && productCount != null ? auctionCount + productCount : null
  const filtered = !!(keyword || range.key)

  const grid = 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3'
  const tabBtn = (active: boolean) =>
    `whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${active ? 'bg-luna-primary text-luna-on-primary' : 'text-luna-body hover:text-luna-primary'}`
  const selectCls = 'cursor-pointer appearance-none rounded-luna-sm border border-luna-line bg-luna-input py-2 pl-3 pr-9 text-sm text-luna-input-ink focus:border-luna-primary focus:outline-none'

  if (!categories.loading && !category) {
    return (
      <LunaLayout title="Không tìm thấy danh mục">
        <LunaSection>
          <EmptyBlock icon="category" title="Không tìm thấy danh mục" text="Danh mục có thể đã ngừng hoạt động hoặc đường dẫn không đúng.">
            <Link to="/danh-muc" className="rounded-full bg-luna-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary">Xem 15 danh mục</Link>
          </EmptyBlock>
        </LunaSection>
      </LunaLayout>
    )
  }

  const name = category?.categoryName ?? '…'

  function onSearch(e: FormEvent) {
    e.preventDefault()
    update({ q: draft.trim() || null })
  }

  return (
    <LunaLayout title={name}>
      <div className="mx-auto max-w-7xl px-6 pt-8 lg:px-12">
        <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Danh mục', to: '/danh-muc' }, { label: name }]} />
      </div>

      {/* Hero danh mục */}
      <section className="mx-auto max-w-7xl px-6 pt-6 lg:px-12">
        <div className="relative overflow-hidden rounded-luna border border-luna-line bg-luna-card">
          <img src={art.img} alt="" className="absolute inset-0 size-full object-cover opacity-40" />
          <div className="absolute inset-0 bg-linear-to-r from-luna-bg via-luna-surface/85 to-luna-surface/30" />
          <div className="relative flex max-w-3xl flex-col gap-4 p-8 sm:p-10">
            <span className="w-fit rounded-full border border-luna-primary/40 bg-luna-elevated/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">
              Danh mục #{String(index + 1 || '—').padStart(2, '0')} • {art.tag}
            </span>
            <h1 className="luna-moonlight text-4xl font-bold uppercase sm:text-5xl">{name}</h1>
            <p className="text-sm leading-relaxed text-luna-body sm:text-base">{category?.description || art.desc}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-luna-sm border border-luna-line bg-luna-surface/70 px-4 py-2 text-xs text-luna-body">
              <Icon name="verified" className="text-base text-luna-primary" />
              <span><strong className="luna-num text-luna-text">{productCount == null ? '—' : formatCount(productCount)}</strong> sản phẩm Mua trên sàn</span>
              <span aria-hidden="true">/</span>
              <span><strong className="luna-num text-luna-text">{auctionCount == null ? '—' : formatCount(auctionCount)}</strong> phiên đấu giá đang mở & sắp mở</span>
              <span aria-hidden="true">/</span>
              <span>100% thẩm định độc bản</span>
            </p>
            <p className="flex items-center gap-1.5 text-xs text-luna-body"><Icon name="security" className="text-base text-luna-primary" />Bảo hiểm vận chuyển & thẩm định kép bởi Luna Vault</p>
          </div>
        </div>
      </section>

      {/* Tabs + bộ lọc */}
      <section aria-label="Bộ lọc" className="mx-auto mt-6 flex max-w-7xl flex-col gap-3 px-6 lg:px-12">
        <div className="flex flex-col justify-between gap-3 rounded-luna border border-luna-line bg-luna-card/80 p-3 md:flex-row md:items-center">
          <div role="tablist" aria-label="Loại giao dịch" className="flex gap-1 overflow-x-auto">
            {([['all', 'Tất cả', allCount], ['buy', 'Mua trên sàn', productCount], ['auction', 'Đấu giá', auctionCount]] as const).map(([k, l, c]) => (
              <button key={k} role="tab" type="button" aria-selected={view === k} onClick={() => update({ xem: k === 'all' ? null : k })} className={tabBtn(view === k)}>
                {l}{c != null && <span className="luna-num"> ({formatCount(c)})</span>}
              </button>
            ))}
          </div>
          <form role="search" onSubmit={onSearch} className="relative w-full md:max-w-xs">
            <label htmlFor="cat-search" className="sr-only">Tìm trong danh mục</label>
            <input id="cat-search" type="search" value={draft} placeholder="Tìm mẫu, số tham chiếu (Ref)..."
              onChange={(e) => { setDraft(e.target.value); if (!e.target.value && keyword) update({ q: null }) }}
              className="w-full rounded-luna-sm border border-luna-line bg-luna-input py-2.5 pl-4 pr-10 text-sm text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none" />
            <Icon name="search" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
          </form>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-luna-body">
            Khoảng giá:
            <span className="relative">
              <select value={range.key} onChange={(e) => update({ gia: e.target.value || null })} className={selectCls}>
                {PRICE_RANGES.map((r) => <option key={r.key || 'all'} value={r.key}>{r.label}</option>)}
              </select>
              <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            </span>
          </label>
          <label className="flex items-center gap-2 text-xs text-luna-body">
            Sắp xếp:
            <span className="relative">
              <select value={sort.key} onChange={(e) => update({ 'sap-xep': e.target.value || null })} className={selectCls}>
                {SORTS.map((s) => <option key={s.key || 'default'} value={s.key}>{s.label}</option>)}
              </select>
              <Icon name="swap_vert" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            </span>
          </label>
          {filtered && (
            <span className="flex flex-wrap items-center gap-2 text-xs text-luna-body">
              Đang áp dụng:
              {keyword && <button type="button" onClick={() => { setDraft(''); update({ q: null }) }} className="flex items-center gap-1 rounded-full border border-luna-primary/40 px-2.5 py-1 text-luna-primary">“{keyword}”<Icon name="close" className="text-sm" /></button>}
              {range.key && <button type="button" onClick={() => update({ gia: null })} className="flex items-center gap-1 rounded-full border border-luna-primary/40 px-2.5 py-1 text-luna-primary">{range.label}<Icon name="close" className="text-sm" /></button>}
              <button type="button" onClick={() => { setDraft(''); update({ q: null, gia: null }) }} className="text-luna-primary underline">Xoá tất cả bộ lọc</button>
            </span>
          )}
        </div>
      </section>

      {/* Đấu giá */}
      {view !== 'buy' && (
        <LunaSection className="pb-6!">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading live eyebrow="Live auction hall" title="Phiên Đấu Giá Đang Mở" />
            {(auctionCount ?? 0) > 0 && (
              <Link to={`/dau-gia?danh-muc=${encodeURIComponent(categoryId)}`} className="inline-flex items-center gap-1 text-sm font-semibold text-luna-primary hover:text-luna-primary-soft">
                Xem tất cả {formatCount(auctionCount ?? 0)} phiên đấu giá <Icon name="arrow_forward" className="text-lg" />
              </Link>
            )}
          </div>
          {auctions.loading ? (
            <CardSkeletons count={3} grid={grid} />
          ) : (auctions.data?.length ?? 0) === 0 ? (
            <EmptyBlock
              icon="schedule"
              title="Chưa có phiên đấu giá trong danh mục này"
              text={`Hiện tại các phiên đấu giá ${name.toLowerCase()} thuộc bộ lọc này đã kết thúc hoặc đang được Hội đồng Thẩm định tiếp nhận lưu kho. Bạn có thể khám phá các sản phẩm Mua trên sàn hoặc xem các phiên đã kết thúc.`}
            >
              <Link to={`/dau-gia?danh-muc=${encodeURIComponent(categoryId)}&trang-thai=da-ket-thuc`}
                className="inline-flex items-center gap-2 rounded-full bg-luna-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary">
                <Icon name="history" className="text-base" />Xem phiên đã kết thúc
              </Link>
              <Link to={`/mua-tren-san?danh-muc=${encodeURIComponent(categoryId)}`}
                className="inline-flex items-center gap-2 rounded-full border border-luna-line px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-text hover:text-luna-primary">
                <Icon name="explore" className="text-base" />Xem sản phẩm mua trên sàn
              </Link>
            </EmptyBlock>
          ) : (
            <div className={grid}>{auctions.data!.map((l) => <AuctionCard key={l.auction_id} lot={l} now={now} />)}</div>
          )}
        </LunaSection>
      )}

      {/* Mua trên sàn */}
      {view !== 'auction' && (
        <LunaSection>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading eyebrowIcon="verified_user" eyebrow="Instant acquisition" title="Tạo Tác Mua Ngay Có Sẵn" />
            {(productCount ?? 0) > 0 && (
              <span className="text-xs text-luna-body">Hiển thị {products.data?.items.length ?? 0} / {formatCount(productCount ?? 0)} tác phẩm</span>
            )}
          </div>
          {products.loading ? (
            <CardSkeletons count={3} cls="h-[26rem]" grid={grid} />
          ) : (products.data?.items.length ?? 0) === 0 ? (
            <EmptyBlock icon="storefront" title="Chưa có sản phẩm Mua trên sàn" text="Sản phẩm giá cố định của danh mục này sẽ xuất hiện ngay khi được phê duyệt niêm yết." />
          ) : (
            <>
              <div className={grid}>
                {products.data!.items.map((p) => <ProductCard key={p.productId} product={p} categoryName={name} />)}
              </div>
              <Pager page={page} totalPages={Math.ceil((productCount ?? 0) / PRODUCT_PAGE)} onChange={(p) => update({ trang: p > 1 ? String(p) : null }, true)} />
            </>
          )}
        </LunaSection>
      )}
    </LunaLayout>
  )
}
