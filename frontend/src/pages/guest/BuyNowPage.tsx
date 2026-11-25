import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { CardSkeletons, ProductCard } from '../../components/guest/LunaCards'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { BUY_POLICIES, sortByDesignOrder } from '../../components/guest/lunaHomeData'
import { Breadcrumb, EmptyBlock, LunaSection, Pager } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { liveAuctionService } from '../../services/liveAuctionService'
import { productService } from '../../services/productService'
import { parseCategories, toggleCategory } from '../../utils/categoryFilter'
import { formatCount } from '../../utils/format'
import type { ProductListParams } from '../../types/product'

const PAGE_SIZE = 12

const PRICE_RANGES: { key: string; label: string; min?: number; max?: number }[] = [
  { key: '', label: 'Tất cả mức giá' },
  { key: 'duoi-10tr', label: 'Dưới 10.000.000 ₫', max: 10_000_000 },
  { key: '10-50tr', label: '10.000.000 ₫ – 50.000.000 ₫', min: 10_000_000, max: 50_000_000 },
  { key: '50-200tr', label: '50.000.000 ₫ – 200.000.000 ₫', min: 50_000_000, max: 200_000_000 },
  { key: 'tren-200tr', label: 'Trên 200.000.000 ₫', min: 200_000_000 },
]

const SORTS: { key: string; label: string; sortBy: ProductListParams['sortBy']; order: ProductListParams['order'] }[] = [
  { key: '', label: 'Mới nhất', sortBy: 'createdAt', order: 'desc' },
  { key: 'gia-tang', label: 'Giá thấp → cao', sortBy: 'price', order: 'asc' },
  { key: 'gia-giam', label: 'Giá cao → thấp', sortBy: 'price', order: 'desc' },
]

/** Dải 4 chính sách mua hàng — dùng ở trang Mua trên sàn và trang chi tiết sản phẩm. */
export function BuyPolicyBand({ title = true }: { title?: boolean }) {
  return (
    <LunaSection tone="abyss">
      {title && (
        <div className="text-center">
          <h2 className="text-2xl font-bold text-luna-primary sm:text-3xl">Chính Sách Mua Hàng Độc Quyền</h2>
          <p className="mt-1 text-sm text-luna-body">Quy chuẩn minh bạch bảo vệ người mua tối đa trên Luna Cyana</p>
        </div>
      )}
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {BUY_POLICIES.map((p) => (
          <li key={p.title} className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-card p-6">
            <Icon name={p.icon} className="text-3xl text-luna-primary" />
            <h3 className="text-lg font-bold text-luna-text">{p.title}</h3>
            <p className="text-sm leading-relaxed text-luna-body">{p.body}</p>
          </li>
        ))}
      </ul>
    </LunaSection>
  )
}

export function BuyNowPage() {
  const [params, setParams] = useSearchParams()
  // Chọn được nhiều danh mục cùng lúc: sản phẩm thuộc bất kỳ danh mục nào đã chọn
  const selectedCats = parseCategories(params.get('danh-muc'))
  const keyword = params.get('q') ?? ''
  const range = PRICE_RANGES.find((r) => r.key === (params.get('gia') ?? '')) ?? PRICE_RANGES[0]
  const sort = SORTS.find((s) => s.key === (params.get('sap-xep') ?? '')) ?? SORTS[0]
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const customMin = Number(params.get('tu')) || undefined
  const customMax = Number(params.get('den')) || undefined
  const [draft, setDraft] = useState(keyword)
  const [minDraft, setMinDraft] = useState(customMin ? String(customMin) : '')
  const [maxDraft, setMaxDraft] = useState(customMax ? String(customMax) : '')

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
  const query: ProductListParams = {
    keyword: keyword || undefined,
    categoryId: selectedCats.join(',') || undefined,
    minPrice: customMin ?? range.min,
    maxPrice: customMax ?? range.max,
    sortBy: sort.sortBy,
    order: sort.order,
    page,
    size: PAGE_SIZE,
  }
  // GET /product/product_list — backend chưa làm endpoint này (API_LIST_FULL ghi To Do): lỗi được coi như "chưa có sản phẩm".
  const list = useAsync(() => productService.list(query), JSON.stringify(query))
  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0
  const catName = (id: string) => categories.data?.find((c) => c.categoryId === id)?.categoryName ?? ''
  const filtered = !!(keyword || selectedCats.length || range.key || customMin || customMax)
  const grid = 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3'

  const chip = (active: boolean) =>
    `whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${active ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'}`

  function applyCustom(e: FormEvent) {
    e.preventDefault()
    update({ gia: null, tu: minDraft.replace(/\D/g, '') || null, den: maxDraft.replace(/\D/g, '') || null })
  }

  return (
    <LunaLayout title="Mua trên sàn">
      <section className="relative w-full overflow-hidden bg-luna-bg px-6 pb-8 pt-8 lg:px-12">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgb(116_220_229/0.14),transparent_60%)]" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-4">
          <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Mua trên sàn' }]} />
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-luna-primary">● Giá cố định</span>
              <h1 className="luna-moonlight mt-1 text-4xl font-bold sm:text-5xl">MUA NGAY</h1>
              <p className="mt-2 max-w-2xl text-sm text-luna-body">Sản phẩm đã được kiểm duyệt, niêm yết giá cố định. Thanh toán VNPAY hoặc COD, giao hàng qua GHN.</p>
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 rounded-luna-sm border border-luna-line bg-luna-card/80 px-4 py-3 text-xs text-luna-text">
              {[['verified', '100% kiểm định vật lý'], ['local_shipping', 'Giao hỏa tốc 48h'], ['hourglass_top', 'Giữ giỏ hàng 15 phút']].map(([i, t]) => (
                <li key={t} className="flex items-center gap-1.5"><Icon name={i} className="text-base text-luna-primary" />{t}</li>
              ))}
            </ul>
          </div>
          <div role="group" aria-label="Danh mục (chọn được nhiều)" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
            <button type="button" aria-pressed={!selectedCats.length} onClick={() => update({ 'danh-muc': null })} className={chip(!selectedCats.length)}>Tất cả</button>
            {(categories.data ?? []).map((c) => {
              const on = selectedCats.includes(c.categoryId)
              return (
                <button key={c.categoryId} type="button" aria-pressed={on}
                  onClick={() => update({ 'danh-muc': toggleCategory(selectedCats, c.categoryId) })} className={chip(on)}>
                  {c.categoryName}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:px-12">
        {/* Bộ lọc */}
        <aside aria-label="Bộ lọc tìm kiếm" className="flex h-fit flex-col gap-6 rounded-luna border border-luna-line bg-luna-card p-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold text-luna-text"><Icon name="tune" className="text-lg text-luna-primary" />Bộ lọc tìm kiếm</span>
            {filtered && (
              <button type="button" onClick={() => { setDraft(''); setMinDraft(''); setMaxDraft(''); setParams(new URLSearchParams(), { replace: true }) }}
                className="text-xs text-luna-primary hover:underline">Xóa tất cả</button>
            )}
          </div>

          <form role="search" onSubmit={(e) => { e.preventDefault(); update({ q: draft.trim() || null }) }} className="flex flex-col gap-2">
            <label htmlFor="buy-search" className="font-sans text-xs font-semibold uppercase tracking-wider text-luna-body">Tên hoặc thương hiệu</label>
            <div className="relative">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
              <input id="buy-search" type="search" value={draft} placeholder="Rolex, Hermès, Leica…"
                onChange={(e) => { setDraft(e.target.value); if (!e.target.value && keyword) update({ q: null }) }}
                className="w-full rounded-luna-sm border border-luna-line bg-luna-input py-2.5 pl-9 pr-3 text-sm text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none" />
            </div>
          </form>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-sans text-xs font-semibold uppercase tracking-wider text-luna-body">Khoảng giá</legend>
            {PRICE_RANGES.map((r) => (
              <label key={r.key || 'all'} className="flex cursor-pointer items-center gap-2.5 text-sm text-luna-text">
                <input type="radio" name="price" checked={!customMin && !customMax && range.key === r.key}
                  onChange={() => { setMinDraft(''); setMaxDraft(''); update({ gia: r.key || null, tu: null, den: null }) }}
                  className="size-4 accent-luna-primary" />
                {r.label}
              </label>
            ))}
            <form onSubmit={applyCustom} className="mt-2 grid grid-cols-[1fr_1fr] gap-2">
              <label className="sr-only" htmlFor="price-min">Giá từ</label>
              <input id="price-min" inputMode="numeric" value={minDraft} onChange={(e) => setMinDraft(e.target.value)} placeholder="Từ ₫"
                className="luna-num w-full rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-xs text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none" />
              <label className="sr-only" htmlFor="price-max">Giá đến</label>
              <input id="price-max" inputMode="numeric" value={maxDraft} onChange={(e) => setMaxDraft(e.target.value)} placeholder="Đến ₫"
                className="luna-num w-full rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-xs text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none" />
              <button type="submit" className="col-span-2 rounded-luna-sm border border-luna-primary/40 py-2 text-xs font-bold uppercase tracking-wider text-luna-primary hover:bg-luna-elevated">Áp dụng</button>
            </form>
          </fieldset>
        </aside>

        {/* Lưới sản phẩm */}
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col justify-between gap-3 border-b border-luna-line/60 pb-4 sm:flex-row sm:items-center">
            <p className="text-sm text-luna-body" role="status">
              {list.loading ? 'Đang tải sản phẩm…' : <>Hiển thị <strong className="luna-num text-luna-text">{formatCount(total)}</strong> sản phẩm <span className="text-luna-muted">|</span> Đã chứng thực lai lịch</>}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="buy-sort" className="text-xs text-luna-body">Sắp xếp:</label>
              <div className="relative">
                <select id="buy-sort" value={sort.key} onChange={(e) => update({ 'sap-xep': e.target.value || null })}
                  className="cursor-pointer appearance-none rounded-luna-sm border border-luna-line bg-luna-input py-2 pl-3 pr-9 text-sm text-luna-input-ink focus:border-luna-primary focus:outline-none">
                  {SORTS.map((s) => <option key={s.key || 'new'} value={s.key}>{s.label}</option>)}
                </select>
                <Icon name="expand_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
              </div>
            </div>
          </div>

          {list.loading ? (
            <CardSkeletons count={6} cls="h-[26rem]" grid={grid} />
          ) : items.length === 0 ? (
            <EmptyBlock
              icon="storefront"
              title={filtered ? 'Không có sản phẩm phù hợp bộ lọc' : 'Chưa có sản phẩm Mua trên sàn'}
              text={filtered
                ? 'Hãy nới rộng khoảng giá, chọn danh mục khác hoặc xoá từ khoá tìm kiếm.'
                : 'Các sản phẩm giá cố định sẽ xuất hiện tại đây ngay khi được Hội đồng Thẩm định phê duyệt. Trong lúc chờ, bạn có thể khám phá các phiên đấu giá.'}
            >
              <Link to="/dau-gia" className="inline-flex items-center gap-2 rounded-full bg-luna-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary">
                <Icon name="gavel" className="text-base" />Khám phá đấu giá
              </Link>
            </EmptyBlock>
          ) : (
            <div className={grid}>
              {items.map((p) => <ProductCard key={p.productId} product={p} categoryName={catName(p.categoryId)} />)}
            </div>
          )}
          {items.length > 0 && (
            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <span className="text-xs text-luna-body">Trang {page} / {Math.max(1, Math.ceil(total / PAGE_SIZE))} ({items.length} trên tổng {formatCount(total)} sản phẩm)</span>
              <Pager page={page} totalPages={Math.ceil(total / PAGE_SIZE)} onChange={(p) => { update({ trang: p > 1 ? String(p) : null }, true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
            </div>
          )}
        </div>
      </section>

      <BuyPolicyBand />
    </LunaLayout>
  )
}
