import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Chip, PageHeader, Pager, Select } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls } from '../../components/buyer/buyerStyles'
import { CardSkeletons, ProductCard } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { sortByDesignOrder } from '../../components/guest/lunaHomeData'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { liveAuctionService } from '../../services/liveAuctionService'
import { productService } from '../../services/productService'
import { parseCategories, toggleCategory } from '../../utils/categoryFilter'
import type { ProductListParams } from '../../types/product'

const PAGE_SIZE = 12

const PRICES: { key: string; label: string; min?: number; max?: number }[] = [
  { key: 'duoi-10tr', label: 'Dưới 10 triệu', max: 10_000_000 },
  { key: '10-50tr', label: '10 – 50 triệu', min: 10_000_000, max: 50_000_000 },
  { key: '50-200tr', label: '50 – 200 triệu', min: 50_000_000, max: 200_000_000 },
  { key: 'tren-200tr', label: 'Trên 200 triệu', min: 200_000_000 },
]

const SORTS: { key: string; label: string; sortBy: ProductListParams['sortBy']; order: ProductListParams['order'] }[] = [
  { key: 'lien-quan', label: 'Liên quan nhất', sortBy: 'relevance', order: 'desc' },
  { key: 'moi-nhat', label: 'Mới nhất', sortBy: 'createdAt', order: 'desc' },
  { key: 'gia-tang', label: 'Giá thấp → cao', sortBy: 'price', order: 'asc' },
  { key: 'gia-giam', label: 'Giá cao → thấp', sortBy: 'price', order: 'desc' },
]

/**
 * Mua trên sàn của buyer (Mục_mua_ngay_buyer.html): GET /product/product_list (từ khoá, danh mục, khoảng giá, sắp xếp).
 * Lọc thương hiệu / tình trạng / phương thức giao trong thiết kế: backend chưa hỗ trợ.
 */
export function BuyerBuyNowPage() {
  return (
    <BuyerLayout title="Mua trên sàn">
      <BuyNow />
    </BuyerLayout>
  )
}

function BuyNow() {
  const [params, setParams] = useSearchParams()
  // Chọn được nhiều danh mục cùng lúc: sản phẩm thuộc bất kỳ danh mục nào đã chọn
  const selectedCats = parseCategories(params.get('danh-muc'))
  const keyword = params.get('q') ?? ''
  const preset = PRICES.find((p) => p.key === params.get('gia'))
  const customMin = Number(params.get('tu')) || undefined
  const customMax = Number(params.get('den')) || undefined
  // Có từ khoá: mặc định "Liên quan nhất" (BM25 + fuzzy ở backend); không có từ khoá thì không hiện lựa chọn này
  const defaultSortKey = keyword ? 'lien-quan' : 'moi-nhat'
  const sortOptions = keyword ? SORTS : SORTS.filter((s) => s.sortBy !== 'relevance')
  const sort = sortOptions.find((s) => s.key === (params.get('sap-xep') ?? defaultSortKey)) ?? sortOptions.find((s) => s.key === defaultSortKey)!
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const [draft, setDraft] = useState(keyword)
  const [range, setRange] = useState({ min: customMin ? String(customMin) : '', max: customMax ? String(customMax) : '' })

  const update = (patch: Record<string, string | null>, keepPage = false) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      if (!keepPage) next.delete('trang')
      return next
    }, { replace: true })
  }

  // Debounce ô tìm kiếm
  useEffect(() => {
    const t = setTimeout(() => {
      const k = draft.trim()
      if (k !== keyword) update({ q: k || null })
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, keyword])

  const categories = useAsync(() => liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)), 'cats')
  const query: ProductListParams = {
    keyword: keyword || undefined,
    categoryId: selectedCats.join(',') || undefined,
    minPrice: customMin ?? preset?.min,
    maxPrice: customMax ?? preset?.max,
    sortBy: sort.sortBy,
    order: sort.order,
    page,
    size: PAGE_SIZE,
  }
  const list = useAsync(() => productService.list(query), JSON.stringify(query))
  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0
  const catName = (id: string) => categories.data?.find((c) => c.categoryId === id)?.categoryName ?? ''
  const grid = 'grid grid-cols-1 gap-5 sm:grid-cols-2 2xl:grid-cols-3'

  const priceLabel = preset?.label ?? (customMin || customMax ? `${customMin ? money(customMin) : '0 ₫'} – ${customMax ? money(customMax) : 'không giới hạn'}` : '')
  const chips = [
    ...(keyword ? [{ k: 'q', label: `“${keyword}”`, clear: () => { setDraft(''); update({ q: null }) } }] : []),
    ...selectedCats.map((id) => ({ k: `c-${id}`, label: catName(id) || id, clear: () => update({ 'danh-muc': toggleCategory(selectedCats, id) }) })),
    ...(priceLabel ? [{ k: 'p', label: priceLabel, clear: () => { setRange({ min: '', max: '' }); update({ gia: null, tu: null, den: null }) } }] : []),
  ]
  const resetAll = () => { setDraft(''); setRange({ min: '', max: '' }); update({ q: null, 'danh-muc': null, gia: null, tu: null, den: null }) }
  const chip = (active: boolean) =>
    `shrink-0 whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${active ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'}`

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        trail={['Trang chủ', 'Mua trên sàn']}
        title="Mua trên sàn"
        text="Sản phẩm giá cố định đã được kiểm duyệt. Giao hàng tận tay qua GHN."
        aside={
          <ul className="flex flex-wrap gap-x-4 gap-y-2 rounded-luna border border-luna-line bg-luna-card/80 px-4 py-3 text-xs text-luna-text">
            {[['verified', 'Đã kiểm duyệt'], ['local_shipping', 'Giao qua GHN'], ['lock', 'Thanh toán bảo mật']].map(([i, t]) => (
              <li key={t} className="flex items-center gap-1.5"><Icon name={i} className="text-base text-luna-primary" />{t}</li>
            ))}
          </ul>
        }
      />

      {/* Danh mục */}
      <div role="group" aria-label="Danh mục (chọn được nhiều)" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <button type="button" aria-pressed={!selectedCats.length} onClick={() => update({ 'danh-muc': null })} className={chip(!selectedCats.length)}>Tất cả</button>
        {(categories.data ?? []).map((c) => {
          const on = selectedCats.includes(c.categoryId)
          return (
            <button key={c.categoryId} type="button" aria-pressed={on} onClick={() => update({ 'danh-muc': toggleCategory(selectedCats, c.categoryId) })} className={chip(on)}>
              {c.categoryName}
            </button>
          )
        })}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        {/* Bộ lọc */}
        <aside aria-label="Bộ lọc" className="flex flex-col gap-5 rounded-luna border border-luna-line bg-luna-card/70 p-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="tune" className="text-lg text-luna-primary" />Bộ lọc</span>
            {chips.length > 0 && <button type="button" onClick={resetAll} className="text-xs font-semibold text-luna-primary hover:underline">Đặt lại</button>}
          </div>
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            <input type="search" aria-label="Tìm sản phẩm" placeholder="Tên, thương hiệu…" value={draft} onChange={(e) => setDraft(e.target.value)} className={`${inputCls} pl-9`} />
          </div>
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-luna-body">Khoảng giá (VND)</p>
            <div className="grid grid-cols-2 gap-2">
              {PRICES.map((p) => (
                <button key={p.key} type="button" aria-pressed={preset?.key === p.key} onClick={() => { setRange({ min: '', max: '' }); update({ gia: preset?.key === p.key ? null : p.key, tu: null, den: null }) }}
                  className={`rounded-luna-sm border px-2 py-2 text-[11px] font-semibold transition-colors ${preset?.key === p.key ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}>
                  {p.label}
                </button>
              ))}
            </div>
            <form className="mt-3 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); update({ gia: null, tu: range.min.replace(/\D/g, '') || null, den: range.max.replace(/\D/g, '') || null }) }}>
              <div className="flex items-center gap-2">
                <input inputMode="numeric" aria-label="Giá từ" placeholder="Từ" value={range.min} onChange={(e) => setRange((r) => ({ ...r, min: e.target.value }))} className={`${inputCls} luna-num !px-2.5 !text-xs`} />
                <span className="text-luna-body">—</span>
                <input inputMode="numeric" aria-label="Giá đến" placeholder="Đến" value={range.max} onChange={(e) => setRange((r) => ({ ...r, max: e.target.value }))} className={`${inputCls} luna-num !px-2.5 !text-xs`} />
              </div>
              <button type="submit" className={`${btnGhost} w-full !py-2`}>Áp dụng</button>
            </form>
          </div>
        </aside>

        {/* Lưới */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col justify-between gap-3 border-b border-luna-line/60 pb-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span role="status" className="text-sm text-luna-body">{list.loading ? 'Đang tải…' : <><span className="luna-num font-semibold text-luna-text">{total}</span> sản phẩm</>}</span>
              {chips.map((c) => <Chip key={c.k} onClear={c.clear}>{c.label}</Chip>)}
            </div>
            <Select label="Sắp xếp" value={sort.key} onChange={(v) => update({ 'sap-xep': v === defaultSortKey ? null : v })} className="sm:w-56">
              {sortOptions.map((s) => <option key={s.key} value={s.key}>Sắp xếp: {s.label}</option>)}
            </Select>
          </div>

          {list.loading && !list.data ? (
            <CardSkeletons count={6} cls="h-[26rem]" grid={grid} />
          ) : list.error ? (
            <EmptyBlock icon="cloud_off" title="Chưa tải được sản phẩm" text={list.error} />
          ) : items.length === 0 ? (
            <EmptyBlock icon="storefront" title={chips.length ? 'Không có sản phẩm phù hợp bộ lọc' : 'Chưa có sản phẩm Mua trên sàn'} text={chips.length ? 'Hãy nới rộng khoảng giá, chọn danh mục khác hoặc xoá từ khoá.' : 'Sản phẩm giá cố định sẽ xuất hiện khi được kiểm duyệt. Trong lúc chờ, hãy khám phá các phiên đấu giá.'}>
              {chips.length ? <button type="button" onClick={resetAll} className={btnGhost}>Xoá bộ lọc</button> : <Link to="/buyer/auctions" className={btnPrimary}><Icon name="gavel" className="text-base" />Khám phá đấu giá</Link>}
            </EmptyBlock>
          ) : (
            <div className={`${grid} transition-opacity ${list.loading ? 'pointer-events-none opacity-50' : ''}`}>
              {items.map((p) => <ProductCard key={p.productId} product={p} categoryName={catName(p.categoryId)} href={`/buyer/mua-tren-san/${encodeURIComponent(p.productId)}`} />)}
            </div>
          )}

          {total > 0 && !list.error && (
            <Pager page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} shown={items.length} size={PAGE_SIZE} unit="sản phẩm" onChange={(p) => { update({ trang: p > 1 ? String(p) : null }, true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
          )}
        </div>
      </div>
    </div>
  )
}
