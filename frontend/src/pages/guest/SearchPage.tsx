import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { AuctionCard, CardSkeletons, ProductCard } from '../../components/guest/LunaCards'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { sortByDesignOrder } from '../../components/guest/lunaHomeData'
import { Breadcrumb, Pager } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { useNow } from '../../hooks/useNow'
import { liveAuctionService } from '../../services/liveAuctionService'
import { productService } from '../../services/productService'
import type { AuctionSort } from '../../types/liveAuction'
import type { ProductListParams } from '../../types/product'
import { formatCount } from '../../utils/format'

const PAGE_SIZE = 9

type Kind = 'all' | 'dau-gia' | 'mua-tren-san'
const KINDS: { key: Kind; label: string; icon: string }[] = [
  { key: 'all', label: 'Tất cả', icon: 'apps' },
  { key: 'dau-gia', label: 'Đấu giá', icon: 'gavel' },
  { key: 'mua-tren-san', label: 'Mua trên sàn', icon: 'shopping_bag' },
]

const SORTS: { key: string; label: string; auction: AuctionSort; sortBy: ProductListParams['sortBy']; order: ProductListParams['order'] }[] = [
  { key: '', label: 'Phù hợp nhất', auction: 'ENDING_SOONEST', sortBy: 'createdAt', order: 'desc' },
  { key: 'gia-giam', label: 'Giá cao → thấp', auction: 'PRICE_DESC', sortBy: 'price', order: 'desc' },
  { key: 'gia-tang', label: 'Giá thấp → cao', auction: 'PRICE_ASC', sortBy: 'price', order: 'asc' },
  { key: 'moi', label: 'Mới niêm yết', auction: 'NEWLY_LISTED', sortBy: 'createdAt', order: 'desc' },
]

const PRICES: { key: string; label: string; min?: number; max?: number }[] = [
  { key: '', label: 'Mọi mức giá' },
  { key: 'duoi-50tr', label: 'Dưới 50 triệu', max: 50_000_000 },
  { key: '50-200tr', label: '50 – 200 triệu', min: 50_000_000, max: 200_000_000 },
  { key: '200tr-1ty', label: '200 triệu – 1 tỷ', min: 200_000_000, max: 1_000_000_000 },
  { key: 'tren-1ty', label: 'Trên 1 tỷ', min: 1_000_000_000 },
]

const SUGGESTIONS = ['Rolex', 'Patek Philippe', 'Hermès', 'Leica', 'Gốm Chu Đậu', 'Kim cương']

/** Trang kết quả tìm kiếm chung: gộp phiên đấu giá và sản phẩm Mua trên sàn theo cùng một từ khoá và bộ lọc. */
export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const keyword = (params.get('q') ?? '').trim()
  const kind = (KINDS.find((k) => k.key === params.get('loai'))?.key ?? 'all') as Kind
  const category = params.get('danh-muc') ?? ''
  const price = PRICES.find((p) => p.key === params.get('gia')) ?? PRICES[0]
  const sort = SORTS.find((s) => s.key === params.get('sap-xep')) ?? SORTS[0]
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const [draft, setDraft] = useState(keyword)
  const [filtersOpen, setFiltersOpen] = useState(false)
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

  const categories = useAsync(() => liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)), 'cats')
  // "Tất cả": chia đôi mỗi trang cho đấu giá và Mua trên sàn; tab riêng dùng toàn bộ trang
  const auctionSize = kind === 'all' ? Math.ceil(PAGE_SIZE / 2) + 1 : PAGE_SIZE
  const productSize = kind === 'all' ? PAGE_SIZE - auctionSize + 1 : PAGE_SIZE
  const auctionQuery = {
    keyword: keyword || undefined,
    category_id: category || undefined,
    min_price: price.min,
    max_price: price.max,
    sort: sort.auction,
    page,
    page_size: auctionSize,
  }
  const productQuery: ProductListParams = {
    keyword: keyword || undefined,
    categoryId: category || undefined,
    minPrice: price.min,
    maxPrice: price.max,
    sortBy: sort.sortBy,
    order: sort.order,
    page,
    size: productSize,
  }
  const auctions = useAsync(() => liveAuctionService.list(auctionQuery), JSON.stringify(auctionQuery))
  // Backend chưa có product_list (To Do): lỗi coi như không có sản phẩm Mua trên sàn
  const products = useAsync(() => productService.list(productQuery).catch(() => ({ page: 1, size: productSize, total: 0, items: [] })), JSON.stringify(productQuery))
  const trending = useAsync(() => liveAuctionService.trendingLots(3).then((r) => r.items), 'trending-3')

  const aTotal = auctions.data?.total ?? 0
  const pTotal = products.data?.total ?? 0
  const total = kind === 'dau-gia' ? aTotal : kind === 'mua-tren-san' ? pTotal : aTotal + pTotal
  const loading = auctions.loading || products.loading
  const showAuctions = kind !== 'mua-tren-san'
  const showProducts = kind !== 'dau-gia'
  const aItems = showAuctions ? (auctions.data?.items ?? []) : []
  const pItems = showProducts ? (products.data?.items ?? []) : []
  const totalPages = Math.max(
    1,
    kind === 'dau-gia' ? Math.ceil(aTotal / auctionSize) : kind === 'mua-tren-san' ? Math.ceil(pTotal / productSize) : Math.max(Math.ceil(aTotal / auctionSize), Math.ceil(pTotal / productSize)),
  )
  const catName = (id: string) => categories.data?.find((c) => c.categoryId === id)?.categoryName ?? ''
  const activeFilters: { label: string; clear: Record<string, null> }[] = [
    ...(keyword ? [{ label: `Từ khoá: ${keyword}`, clear: { q: null } }] : []),
    ...(category ? [{ label: catName(category) || 'Danh mục', clear: { 'danh-muc': null } }] : []),
    ...(price.key ? [{ label: `Giá: ${price.label}`, clear: { gia: null } }] : []),
  ]
  const grid = 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3'

  function search(e: FormEvent) {
    e.preventDefault()
    update({ q: draft.trim() || null })
  }

  const chip = (active: boolean) =>
    `inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors ${
      active ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'
    }`

  return (
    <LunaLayout title={keyword ? `Tìm kiếm: ${keyword}` : 'Tìm kiếm'}>
      <section className="relative w-full overflow-hidden bg-luna-bg px-6 pb-8 pt-8 lg:px-12">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgb(116_220_229/0.14),transparent_60%)]" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-5">
          <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Kết quả tìm kiếm' }]} />
          <form role="search" onSubmit={search} className="flex gap-2">
            <div className="relative flex-1">
              <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-luna-input-ink/60" />
              <input
                type="search"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={100}
                aria-label="Tìm phiên đấu giá, sản phẩm"
                placeholder="Tìm phiên đấu giá, sản phẩm, thương hiệu…"
                className="h-14 w-full rounded-luna-sm border border-luna-line bg-luna-input pl-12 pr-4 text-base text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none"
              />
            </div>
            <button type="submit" className="inline-flex h-14 items-center gap-2 rounded-luna-sm bg-luna-primary px-6 text-sm font-bold text-luna-on-primary hover:brightness-110">
              <Icon name="manage_search" className="text-lg" /> Tìm kiếm
            </button>
          </form>
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <h1 className="text-3xl font-bold text-luna-text sm:text-4xl" role="status">
              {loading ? (
                'Đang tìm…'
              ) : keyword ? (
                <>
                  Tìm thấy <span className="luna-num text-luna-primary">{formatCount(total)}</span> kết quả cho <i className="font-serif text-luna-primary">“{keyword}”</i>
                </>
              ) : (
                <>
                  <span className="luna-num text-luna-primary">{formatCount(total)}</span> phiên và sản phẩm đang niêm yết
                </>
              )}
            </h1>
            <label className="flex items-center gap-2 text-xs text-luna-body">
              Sắp xếp:
              <span className="relative">
                <select
                  value={sort.key}
                  onChange={(e) => update({ 'sap-xep': e.target.value || null })}
                  className="cursor-pointer appearance-none rounded-luna-sm border border-luna-line bg-luna-input py-2 pl-3 pr-9 text-sm text-luna-input-ink focus:border-luna-primary focus:outline-none"
                >
                  {SORTS.map((s) => (
                    <option key={s.key || 'rel'} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
              </span>
            </label>
          </div>
          <div role="tablist" aria-label="Loại kết quả" className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button key={k.key} type="button" role="tab" aria-selected={kind === k.key} onClick={() => update({ loai: k.key === 'all' ? null : k.key })} className={chip(kind === k.key)}>
                <Icon name={k.icon} className="text-base" />
                {k.label}
                <span className="luna-num rounded-full bg-black/15 px-2 text-xs">{loading ? '…' : formatCount(k.key === 'all' ? aTotal + pTotal : k.key === 'dau-gia' ? aTotal : pTotal)}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:px-12">
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="search-filters"
          onClick={() => setFiltersOpen((v) => !v)}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-luna-sm border border-luna-line bg-luna-card text-sm font-semibold text-luna-text lg:hidden"
        >
          <Icon name="tune" className="text-lg text-luna-primary" /> {filtersOpen ? 'Ẩn bộ lọc' : 'Hiện bộ lọc'}
          {(category || price.key) && <span className="size-2 rounded-full bg-luna-primary" aria-label="Đang có bộ lọc" />}
        </button>
        <aside id="search-filters" aria-label="Bộ lọc" className={`${filtersOpen ? 'flex' : 'hidden'} h-fit flex-col gap-6 rounded-luna border border-luna-line bg-luna-card p-5 lg:sticky lg:top-24 lg:flex`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold text-luna-text">
              <Icon name="tune" className="text-lg text-luna-primary" /> Bộ lọc
            </span>
            {(category || price.key) && (
              <button type="button" onClick={() => update({ 'danh-muc': null, gia: null })} className="text-xs text-luna-primary hover:underline">
                Xoá lọc
              </button>
            )}
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-luna-body">Danh mục</legend>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-luna-text">
              <input type="radio" name="cat" checked={!category} onChange={() => update({ 'danh-muc': null })} className="size-4 accent-luna-primary" />
              Tất cả danh mục
            </label>
            {(categories.data ?? []).map((c) => (
              <label key={c.categoryId} className="flex cursor-pointer items-center gap-2.5 text-sm text-luna-text">
                <input type="radio" name="cat" checked={category === c.categoryId} onChange={() => update({ 'danh-muc': c.categoryId })} className="size-4 accent-luna-primary" />
                {c.categoryName}
              </label>
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-luna-body">Khoảng giá</legend>
            {PRICES.map((p) => (
              <label key={p.key || 'all'} className="flex cursor-pointer items-center gap-2.5 text-sm text-luna-text">
                <input type="radio" name="price" checked={price.key === p.key} onChange={() => update({ gia: p.key || null })} className="size-4 accent-luna-primary" />
                {p.label}
              </label>
            ))}
          </fieldset>
          <p className="flex items-start gap-2 rounded-luna-sm border border-luna-line bg-luna-surface p-3 text-xs leading-5 text-luna-body">
            <Icon name="verified" className="text-base text-luna-primary" /> Mọi hiện vật đều qua kiểm duyệt trước khi lên sàn.
          </p>
        </aside>

        <div className="flex min-w-0 flex-col gap-6">
          {activeFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-luna-body">Đang lọc:</span>
              {activeFilters.map((f) => (
                <button key={f.label} type="button" onClick={() => update(f.clear)} className="inline-flex items-center gap-1 rounded-full border border-luna-line bg-luna-card px-3 py-1 text-luna-text hover:border-luna-primary">
                  {f.label} <Icon name="close" className="text-sm!" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setDraft('')
                  setParams(new URLSearchParams(), { replace: true })
                }}
                className="text-luna-primary hover:underline"
              >
                Xoá tất cả
              </button>
            </div>
          )}

          {loading ? (
            <CardSkeletons count={6} cls="h-[28rem]" grid={grid} />
          ) : aItems.length + pItems.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-luna border border-luna-line bg-luna-card px-6 py-14 text-center">
              <Icon name="search_off" className="text-5xl text-luna-primary" />
              <h2 className="text-2xl font-bold text-luna-text">{keyword ? `Không tìm thấy kết quả cho “${keyword}”` : 'Không có kết quả phù hợp bộ lọc'}</h2>
              <p className="max-w-lg text-sm text-luna-body">Hiện vật bạn tìm có thể chưa được đưa vào đấu giá hoặc đang trong quá trình thẩm định. Thử từ khoá khác hoặc bỏ bớt bộ lọc.</p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setDraft(s)
                      update({ q: s, 'danh-muc': null, gia: null })
                    }}
                    className="rounded-full border border-luna-line bg-luna-surface px-3 py-1.5 text-xs text-luna-text hover:border-luna-primary hover:text-luna-primary"
                  >
                    #{s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <ul className={grid}>
                {aItems.map((lot) => (
                  <li key={`a-${lot.auction_id}`}>
                    <AuctionCard lot={lot} now={now} />
                  </li>
                ))}
                {pItems.map((p) => (
                  <li key={`p-${p.productId}`}>
                    <ProductCard product={p} categoryName={catName(p.categoryId)} />
                  </li>
                ))}
              </ul>
              <Pager page={page} totalPages={totalPages} onChange={(p) => update({ trang: String(p) }, true)} />
            </>
          )}
        </div>
      </section>

      {!loading && aItems.length + pItems.length === 0 && (trending.data?.length ?? 0) > 0 && (
        <section className="mx-auto max-w-7xl px-6 pb-14 lg:px-12">
          <div className="mb-5 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-luna-primary">Đề xuất cho bạn</p>
              <h2 className="text-2xl font-bold text-luna-text">Phiên đấu giá nổi bật hôm nay</h2>
            </div>
            <Link to="/dau-gia" className="text-sm font-semibold text-luna-primary hover:underline">
              Xem tất cả phiên →
            </Link>
          </div>
          <ul className={grid}>
            {trending.data!.map((lot) => (
              <li key={lot.auction_id}>
                <AuctionCard lot={lot} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </LunaLayout>
  )
}
