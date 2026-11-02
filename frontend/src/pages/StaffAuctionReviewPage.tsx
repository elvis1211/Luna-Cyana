import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Eyebrow } from '../components/common/Eyebrow'
import { Pagination } from '../components/common/Pagination'
import { ProductImage } from '../components/common/ProductImage'
import { ReviewSummaryCards } from '../components/staff/ReviewSummaryCards'
import { getErrorMessage } from '../services/apiError'
import { categoryService } from '../services/categoryService'
import { staffAuctionService } from '../services/staffAuctionService'
import type { Category } from '../types/category'
import type { AuctionReview, AuctionReviewListResponse, AuctionReviewStatus } from '../types/staffAuction'
import { formatDateTime, formatReviewTime, formatVnd } from '../utils/format'
import { inputCls, labelCls } from '../utils/styles'

const PAGE_SIZE = 10
const MAX_TEXT = 100

const TABS: { key: AuctionReviewStatus; label: string }[] = [
  { key: 'PENDING_REVIEW', label: 'Waiting for review' },
  { key: 'REJECTED', label: 'Rejected' },
]

/** Bộ lọc đang áp dụng; nguồn sự thật là query string trên URL để quay lại từ trang chi tiết vẫn giữ nguyên. */
interface Filters {
  keyword: string
  categoryId: string
  seller: string
  from: string
  to: string
}

const NO_FILTERS: Filters = { keyword: '', categoryId: '', seller: '', from: '', to: '' }

const hasFilters = (f: Filters) => Object.values(f).some((v) => v !== '')

function readFilters(params: URLSearchParams): Filters {
  return {
    keyword: params.get('q') ?? '',
    categoryId: params.get('category') ?? '',
    seller: params.get('seller') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  }
}

/** Ghi lại URL: bỏ tham số rỗng, mặc định (tab chờ duyệt, trang 1) không hiện trên URL. */
function buildSearch(status: AuctionReviewStatus, filters: Filters, page: number): string {
  const sp = new URLSearchParams()
  if (status !== 'PENDING_REVIEW') sp.set('status', status)
  if (filters.keyword) sp.set('q', filters.keyword)
  if (filters.categoryId) sp.set('category', filters.categoryId)
  if (filters.seller) sp.set('seller', filters.seller)
  if (filters.from) sp.set('from', filters.from)
  if (filters.to) sp.set('to', filters.to)
  if (page > 1) sp.set('page', String(page))
  const text = sp.toString()
  return text ? `?${text}` : ''
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-widest text-stone-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-stone-200">{value}</dd>
    </div>
  )
}

/** Cả thẻ bấm được nhờ link kéo giãn (::after phủ kín thẻ); người dùng bàn phím chỉ cần tab tới tiêu đề. */
function ReviewCard({ auction, returnTo }: { auction: AuctionReview; returnTo: string }) {
  const pending = auction.status === 'PENDING_REVIEW'
  return (
    <article className="relative grid grid-cols-1 gap-5 rounded-xl border border-zinc-800/60 bg-stone-900 p-5 transition hover:border-amber-300/40 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-amber-300/70 md:grid-cols-[160px_minmax(0,1fr)]">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-stone-950">
        <ProductImage src={auction.image_urls[0]} alt="" />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            {auction.category ?? 'Uncategorized'} · #{auction.auction_id}
          </p>
          <h2 className="mt-1 break-words font-display text-2xl text-stone-100">
            <Link
              to={`/staff/auctions/${encodeURIComponent(auction.auction_id)}`}
              state={{ returnTo }}
              className="outline-none after:absolute after:inset-0 after:content-['']"
            >
              {auction.product_name}
              <span className="sr-only">
                {' '}
                — {pending ? 'review' : 'view'} auction {auction.auction_id}
              </span>
            </Link>
          </h2>
          <p className="mt-1 break-words text-sm text-stone-400">
            {auction.brand ? `${auction.brand} · ` : ''}Seller: {auction.seller_name ?? 'Unknown'}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Spec label="Starting price" value={formatVnd(auction.starting_price)} />
          <Spec label="Starts" value={formatDateTime(auction.start_time)} />
          <Spec label="Submitted" value={formatReviewTime(auction.submitted_at ?? auction.created_at)} />
        </dl>
        {auction.reject_reason && (
          <p className="break-words rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300">
            Rejected{auction.reviewed_at ? ` on ${formatDateTime(auction.reviewed_at)}` : ''}: {auction.reject_reason}
          </p>
        )}
        <div aria-hidden="true">
          <span className="nx-gold inline-flex min-h-11 items-center rounded-md bg-amber-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-yellow-950">
            {pending ? 'Review' : 'View details'}
          </span>
        </div>
      </div>
    </article>
  )
}

type CategoryState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: Category[] }

const fieldCls = `${inputCls} !pl-4`

function FilterBar({
  applied,
  categories,
  onApply,
  onClear,
}: {
  applied: Filters
  categories: CategoryState
  onApply: (filters: Filters) => void
  onClear: () => void
}) {
  const [draft, setDraft] = useState<Filters>(applied)
  // Khi bộ lọc đang áp dụng đổi từ bên ngoài (Back, xoá bộ lọc, đổi tab) thì đồng bộ lại ô nhập
  const appliedKey = JSON.stringify(applied)
  const [seenKey, setSeenKey] = useState(appliedKey)
  if (seenKey !== appliedKey) {
    setSeenKey(appliedKey)
    setDraft(applied)
  }

  const set = (field: keyof Filters) => (value: string) => setDraft((current) => ({ ...current, [field]: value }))
  const rangeError = draft.from && draft.to && draft.from > draft.to ? 'The "from" date must not be after the "to" date.' : null

  function submit(event: FormEvent) {
    event.preventDefault()
    if (rangeError) return
    onApply({ ...draft, keyword: draft.keyword.trim(), seller: draft.seller.trim() })
  }

  const known = categories.status === 'ready' && categories.items.some((c) => c.categoryId === draft.categoryId)

  return (
    <form
      onSubmit={submit}
      role="search"
      aria-label="Filter auctions"
      className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-800/60 bg-stone-900 p-5 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div className="flex flex-col gap-1 sm:col-span-2">
        <label htmlFor="review-keyword" className={labelCls}>
          Auction ID or product name
        </label>
        <input
          id="review-keyword"
          type="search"
          value={draft.keyword}
          maxLength={MAX_TEXT}
          placeholder="e.g. 123 or Rolex"
          onChange={(e) => set('keyword')(e.target.value)}
          className={fieldCls}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="review-seller" className={labelCls}>
          Seller
        </label>
        <input
          id="review-seller"
          type="search"
          value={draft.seller}
          maxLength={MAX_TEXT}
          placeholder="Part of the seller name"
          onChange={(e) => set('seller')(e.target.value)}
          className={fieldCls}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="review-category" className={labelCls}>
          Category
        </label>
        <select
          id="review-category"
          value={draft.categoryId}
          disabled={categories.status !== 'ready'}
          onChange={(e) => set('categoryId')(e.target.value)}
          className={`${fieldCls} cursor-pointer disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <option value="">
            {categories.status === 'loading' ? 'Loading categories…' : categories.status === 'error' ? 'Categories unavailable' : 'All categories'}
          </option>
          {categories.status === 'ready' &&
            categories.items.map((c) => (
              <option key={c.categoryId} value={c.categoryId}>
                {c.categoryName}
              </option>
            ))}
          {categories.status === 'ready' && draft.categoryId && !known && <option value={draft.categoryId}>Category {draft.categoryId}</option>}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="review-from" className={labelCls}>
          Submitted from
        </label>
        <input
          id="review-from"
          type="date"
          value={draft.from}
          max={draft.to || undefined}
          aria-invalid={!!rangeError}
          aria-describedby="review-date-help"
          onChange={(e) => set('from')(e.target.value)}
          className={fieldCls}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="review-to" className={labelCls}>
          Submitted to
        </label>
        <input
          id="review-to"
          type="date"
          value={draft.to}
          min={draft.from || undefined}
          aria-invalid={!!rangeError}
          aria-describedby="review-date-help"
          onChange={(e) => set('to')(e.target.value)}
          className={fieldCls}
        />
      </div>
      <p id="review-date-help" className={`text-xs sm:col-span-2 ${rangeError ? 'text-red-300' : 'text-stone-500'}`} role={rangeError ? 'alert' : undefined}>
        {rangeError ?? 'Dates are days in Vietnam time (GMT+7), both ends included.'}
      </p>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 sm:justify-end">
        <button
          type="button"
          onClick={() => {
            setDraft(NO_FILTERS)
            onClear()
          }}
          disabled={!hasFilters(applied) && !hasFilters(draft)}
          className="min-h-11 rounded-md border border-zinc-700 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-stone-300 transition hover:border-amber-300/60 hover:text-stone-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Clear filters
        </button>
        <button
          type="submit"
          disabled={!!rangeError}
          className="nx-gold inline-flex min-h-11 items-center rounded-md bg-amber-300 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-yellow-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Search
        </button>
      </div>
    </form>
  )
}

type Loaded = { key: string; result: AuctionReviewListResponse } | { key: string; error: string }

export function StaffAuctionReviewPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  const tab: AuctionReviewStatus = params.get('status') === 'REJECTED' ? 'REJECTED' : 'PENDING_REVIEW'
  const filters = readFilters(params)
  const pageParam = Number(params.get('page'))
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1
  // Khoá của yêu cầu đang cần: kết quả chỉ được dùng khi khớp khoá, nên phản hồi cũ không ghi đè phản hồi mới
  const queryKey = buildSearch(tab, filters, page) || '?'
  const returnTo = `${location.pathname}${location.search}`

  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [categories, setCategories] = useState<CategoryState>({ status: 'loading' })
  // Thông báo thành công từ trang chi tiết đi kèm theo điều hướng
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  // Xoá state khỏi history để F5 không hiện lại thông báo cũ (giữ nguyên query string)
  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) {
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
    }
  }, [location.pathname, location.search, location.state, navigate])

  // Mọi danh mục (cả INACTIVE) vì phiên cũ vẫn có thể thuộc danh mục đã ẩn
  useEffect(() => {
    let active = true
    categoryService
      .list({ size: 100 })
      .then((res) => active && setCategories({ status: 'ready', items: res.items }))
      .catch(() => active && setCategories({ status: 'error' }))
    return () => {
      active = false
    }
  }, [])

  const { keyword, categoryId, seller, from, to } = filters
  useEffect(() => {
    let active = true
    staffAuctionService
      .listAuctions({
        status: tab,
        keyword: keyword || undefined,
        categoryId: categoryId || undefined,
        seller: seller || undefined,
        submittedFrom: from || undefined,
        submittedTo: to || undefined,
        page,
        size: PAGE_SIZE,
      })
      .then((data) => {
        if (!active) return
        // Hết dòng ở trang cuối (vd. vừa xử lý xong) hoặc URL trỏ quá trang: nhảy về trang cuối thật sự
        if (data.data.length === 0 && page > 1) {
          setParams(buildSearch(tab, { keyword, categoryId, seller, from, to }, data.pagination.total_pages).replace(/^\?/, ''), { replace: true })
          return
        }
        setLoaded({ key: queryKey, result: data })
      })
      .catch((cause) => {
        if (active) setLoaded({ key: queryKey, error: getErrorMessage(cause) })
      })
    return () => {
      active = false
    }
  }, [tab, keyword, categoryId, seller, from, to, page, queryKey, setParams])

  function go(nextTab: AuctionReviewStatus, nextFilters: Filters, nextPage: number, replace = false) {
    setNotice(null)
    setParams(buildSearch(nextTab, nextFilters, nextPage).replace(/^\?/, ''), { replace })
  }

  const current = loaded?.key === queryKey ? loaded : null
  const error = current && 'error' in current ? current.error : null
  const result = current && 'result' in current ? current.result : null
  const filtered = hasFilters(filters)

  return (
    <>
      <header className="flex flex-col gap-2">
        <Eyebrow>STAFF CONSOLE</Eyebrow>
        <h1 className="font-display text-4xl font-normal leading-12 text-stone-200">Auction Review</h1>
        <p className="text-sm leading-5 text-stone-300">Buyers only see an auction after it is approved here. Oldest submissions come first.</p>
      </header>

      <ReviewSummaryCards />

      <FilterBar applied={filters} categories={categories} onApply={(next) => go(tab, next, 1)} onClear={() => go(tab, NO_FILTERS, 1)} />

      <div role="tablist" aria-label="Review status" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => tab !== item.key && go(item.key, filters, 1)}
            className={`min-h-11 rounded-full border px-4 py-2 text-xs font-semibold transition ${
              tab === item.key ? 'border-amber-300/60 bg-amber-300/10 text-amber-300' : 'border-zinc-800/60 text-stone-400 hover:text-stone-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {notice && <Alert kind="success">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}

      {!current ? (
        <p role="status" className="text-sm text-stone-400">
          Loading auctions…
        </p>
      ) : result && result.data.length > 0 ? (
        <section aria-label="Auctions" className="flex flex-col gap-4">
          <p role="status" className="text-xs text-stone-400">
            {result.pagination.total_items} {result.pagination.total_items === 1 ? 'auction' : 'auctions'}
            {filtered ? (result.pagination.total_items === 1 ? ' matches your filters' : ' match your filters') : ''} · page {result.pagination.page} of {result.pagination.total_pages}
          </p>
          {result.data.map((auction) => (
            <ReviewCard key={auction.auction_id} auction={auction} returnTo={returnTo} />
          ))}
          <Pagination page={result.pagination.page} totalPages={result.pagination.total_pages} onChange={(next) => go(tab, filters, next)} />
        </section>
      ) : !error ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-zinc-800/60 bg-stone-900 p-8 text-center">
          <p className="text-sm text-stone-400">
            {filtered
              ? 'No auctions match your filters.'
              : tab === 'PENDING_REVIEW'
                ? 'No auctions are waiting for review.'
                : 'No rejected auctions.'}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={() => go(tab, NO_FILTERS, 1)}
              className="min-h-11 rounded-md border border-amber-300/50 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-amber-300 transition hover:bg-amber-300/10"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : null}
    </>
  )
}
