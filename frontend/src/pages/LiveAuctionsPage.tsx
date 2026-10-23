import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Icon } from '../components/common/Icon'
import { Alert } from '../components/common/Alert'
import { Pagination } from '../components/common/Pagination'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { LiveAuctionCard, LiveAuctionCardSkeleton } from '../components/live-auction/LiveAuctionCard'
import { FilterSelect } from '../components/live-auction/FilterSelect'
import { EmptyState } from '../components/live-auction/EmptyState'
import { LotArchiveModal } from '../components/live-auction/LotArchiveModal'
import { ConfirmBidModal } from '../components/live-auction/ConfirmBidModal'
import { liveAuctionService } from '../services/liveAuctionService'
import { getErrorMessage } from '../services/apiError'
import { useNow } from '../hooks/useNow'
import '../styles/nexusTheme.css'
import { CONDITIONS, PAGE_SIZES, PRICE_RANGES, SORTS, TABS, shortUsd, type PriceRangeKey } from '../utils/liveAuction'
import type { PlaceBidResponse } from '../types/bid'
import type {
  AuctionSort,
  AuctionTab,
  AuctionTabCounts,
  Category,
  LiveAuctionFilters,
  LiveAuctionItem,
  LiveAuctionListResponse,
  LotCondition,
} from '../types/liveAuction'

type View = 'grid' | 'list'

const chipCls =
  'flex items-center gap-1.5 rounded-full border border-white/5 bg-(--nx-surface-high)/70 py-1 pl-3 pr-2 text-[10px] font-medium uppercase tracking-[0.12em] text-(--nx-text)'

// Giá trị mặc định — không tính là bộ lọc người dùng chọn
const DEFAULT_TAB: AuctionTab = 'LIVE_NOW'
const DEFAULT_PRICE: PriceRangeKey = 'ANY'

export function LiveAuctionsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const now = useNow()

  // ── Bộ lọc ──
  const [tab, setTab] = useState<AuctionTab | null>(DEFAULT_TAB)
  const [search, setSearch] = useState('')
  const [keyword, setKeyword] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [priceKey, setPriceKey] = useState<PriceRangeKey>(DEFAULT_PRICE)
  const [custom, setCustom] = useState<{ min?: number; max?: number }>({})
  const [condition, setCondition] = useState<LotCondition | ''>('')
  const [sort, setSort] = useState<AuctionSort>('ENDING_SOONEST')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])

  // ── Giao diện ──
  const [view, setView] = useState<View>('grid')
  const [showFilters, setShowFilters] = useState(false)
  const [draft, setDraft] = useState({ min: '', max: '' })
  const [simulateEmpty, setSimulateEmpty] = useState(false)
  const [archive, setArchive] = useState<LiveAuctionItem | null>(null)
  const [bidding, setBidding] = useState<LiveAuctionItem | null>(null)
  const [notice, setNotice] = useState('')
  const [watchOverrides, setWatchOverrides] = useState<Record<string, boolean>>({})

  // ── Dữ liệu ──
  const [categories, setCategories] = useState<Category[]>([])
  const [counts, setCounts] = useState<AuctionTabCounts | null>(null)
  const [listState, setListState] = useState<{ key: string; res?: LiveAuctionListResponse; error?: string }>({ key: '' })

  // Ô tìm kiếm: debounce 350ms
  useEffect(() => {
    const t = setTimeout(() => {
      setKeyword(search.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(t)
  }, [search])

  const filters = useMemo<LiveAuctionFilters>(() => {
    const range = priceKey === 'CUSTOM' ? custom : PRICE_RANGES.find((r) => r.key === priceKey)
    return {
      keyword: keyword || undefined,
      category_id: categoryId || undefined,
      min_price: range?.min,
      max_price: range?.max,
      condition: condition || undefined,
    }
  }, [keyword, categoryId, priceKey, custom, condition])

  const filtersKey = JSON.stringify(filters)
  const listKey = JSON.stringify({ ...filters, tab, sort, page, pageSize })

  // GET /category/category_list
  useEffect(() => {
    let alive = true
    liveAuctionService
      .categories()
      .then((r) => alive && setCategories(r.items))
      .catch(() => alive && setCategories([]))
    return () => {
      alive = false
    }
  }, [])

  // GET /auction/auction_tabs — cùng bộ filter với danh sách
  useEffect(() => {
    let alive = true
    liveAuctionService
      .tabCounts(JSON.parse(filtersKey) as LiveAuctionFilters)
      .then((c) => alive && setCounts(c))
      .catch(() => alive && setCounts(null))
    return () => {
      alive = false
    }
  }, [filtersKey])

  // GET /auction/auction_list
  useEffect(() => {
    let alive = true
    liveAuctionService
      .list({ ...(JSON.parse(filtersKey) as LiveAuctionFilters), tab: tab ?? undefined, sort, page, page_size: pageSize })
      .then((res) => alive && setListState({ key: listKey, res }))
      .catch((err: unknown) => alive && setListState({ key: listKey, error: getErrorMessage(err) }))
    return () => {
      alive = false
    }
  }, [listKey, filtersKey, tab, sort, page, pageSize])

  // Tự ẩn thông báo
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(t)
  }, [notice])

  const loading = listState.key !== listKey
  const res = loading ? undefined : listState.res
  const items = res?.items ?? []
  const total = res?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const showEmpty = simulateEmpty || (!loading && !listState.error && items.length === 0)

  // ── Hành động ──
  const resetPage = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }

  const resetAll = () => {
    setTab(DEFAULT_TAB)
    setSearch('')
    setKeyword('')
    setCategoryId('')
    setPriceKey(DEFAULT_PRICE)
    setCustom({})
    setDraft({ min: '', max: '' })
    setCondition('')
    setSimulateEmpty(false)
    setPage(1)
  }

  const selectTab = (key: AuctionTab) => {
    setTab((cur) => (cur === key ? null : key))
    setPage(1)
  }

  const applyCustomPrice = () => {
    const min = draft.min ? Number(draft.min) : undefined
    const max = draft.max ? Number(draft.max) : undefined
    if ((min !== undefined && (Number.isNaN(min) || min < 0)) || (max !== undefined && (Number.isNaN(max) || max < 0))) {
      setNotice('Please enter a valid price.')
      return
    }
    if (min !== undefined && max !== undefined && min > max) {
      setNotice('Minimum price must not exceed maximum price.')
      return
    }
    if (min === undefined && max === undefined) setPriceKey('ANY')
    else {
      setCustom({ min, max })
      setPriceKey('CUSTOM')
    }
    setPage(1)
    setShowFilters(false)
  }

  // Khách -> sang Login (nhớ trang đích). Đã đăng nhập -> vào phòng đấu giá.
  const goAuction = (auctionId: string) => {
    const target = `/auction/${auctionId}`
    if (user) navigate(target)
    else navigate('/login', { state: { from: target } })
  }

  // Lot đang chạy -> mở modal Confirm Your Bid (khách thì sang Login)
  const openBid = (item: LiveAuctionItem) => {
    if (item.status !== 'ACTIVE') return goAuction(item.auction_id)
    if (user) setBidding(item)
    else navigate('/login', { state: { from: '/buyer/auctions' } })
  }

  // POST /bids/place-bid thành công -> cập nhật giá, số bid, giờ kết thúc (anti-sniping) trên thẻ
  const onBidPlaced = (res: PlaceBidResponse) => {
    setListState((s) =>
      s.res
        ? {
            ...s,
            res: {
              ...s.res,
              items: s.res.items.map((it) =>
                it.auction_id === res.auction_id
                  ? {
                      ...it,
                      current_price: res.current_price,
                      bid_count: it.bid_count + 1,
                      end_time: res.auction_end_time,
                      extended_minutes: it.extended_minutes + (res.extended ? 5 : 0),
                    }
                  : it,
              ),
            },
          }
        : s,
    )
  }

  // POST /watchlist/ · DELETE /watchlist/{auction_id} — cập nhật lạc quan, lỗi thì hoàn tác
  const toggleWatch = useCallback(
    async (item: LiveAuctionItem, current: boolean) => {
      if (!user) {
        navigate('/login', { state: { from: '/buyer/auctions' } })
        return
      }
      setWatchOverrides((o) => ({ ...o, [item.auction_id]: !current }))
      try {
        if (current) await liveAuctionService.removeFromWatchlist(item.auction_id)
        else await liveAuctionService.addToWatchlist(item.auction_id)
        setNotice(current ? 'Removed from your watchlist.' : 'Added to your watchlist.')
      } catch (err) {
        setWatchOverrides((o) => ({ ...o, [item.auction_id]: current }))
        setNotice(getErrorMessage(err))
      }
    },
    [user, navigate],
  )

  // ── Nhãn bộ lọc đang áp dụng ──
  const priceLabel =
    priceKey === 'CUSTOM'
      ? `${custom.min !== undefined ? shortUsd(custom.min) : '$0'} - ${custom.max !== undefined ? shortUsd(custom.max) : 'Any'}`
      : PRICE_RANGES.find((r) => r.key === priceKey)?.label.replace(' – ', ' - ')
  const chips: { key: string; label: string; onRemove: () => void }[] = [
    ...(tab && tab !== DEFAULT_TAB
      ? [{ key: 'tab', label: `Status: ${TABS.find((t) => t.key === tab)?.label}`, onRemove: () => resetPage(setTab)(DEFAULT_TAB) }]
      : []),
    ...(keyword ? [{ key: 'kw', label: `Search: “${keyword}”`, onRemove: () => setSearch('') }] : []),
    ...(categoryId
      ? [{ key: 'cat', label: `Category: ${categories.find((c) => c.categoryId === categoryId)?.categoryName ?? categoryId}`, onRemove: () => resetPage(setCategoryId)('') }]
      : []),
    ...(priceKey !== DEFAULT_PRICE ? [{ key: 'price', label: `Price: ${priceLabel}`, onRemove: () => resetPage(setPriceKey)(DEFAULT_PRICE) }] : []),
    ...(condition
      ? [{ key: 'cond', label: `Condition: ${CONDITIONS.find((c) => c.key === condition)?.label}`, onRemove: () => resetPage(setCondition)('') }]
      : []),
  ]

  const priceOptions = [
    ...PRICE_RANGES.map((r) => ({ value: r.key as PriceRangeKey, label: r.key === 'ANY' ? 'Price Range (Any)' : `Price Range (${r.label})` })),
    ...(priceKey === 'CUSTOM' ? [{ value: 'CUSTOM' as PriceRangeKey, label: `Price Range (${priceLabel})` }] : []),
  ]

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  return (
    <div className="nx-theme min-h-screen bg-(--nx-bg)">
      <Navbar />

      <main className="nx-font relative mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-8 lg:px-16">
        <div className="pointer-events-none absolute left-1/2 top-[-120px] h-80 w-[900px] max-w-full -translate-x-1/2 rounded-xl bg-linear-to-b from-(--nx-secondary)/10 via-(--nx-secondary)/5 to-(--nx-secondary)/0 blur-3xl" />

        {/* ── Tiêu đề ── */}
        <section className="relative flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-4xl text-(--nx-text) sm:text-5xl">Live Auctions</h1>
            <p className="max-w-xl text-[15px] leading-6 text-(--nx-text-muted)">
              Bid on rare masterworks, grand complications, and museum-grade artifacts from verified private estates
              and institutional consignors.
            </p>
          </div>
          <div className="flex w-fit items-center gap-2 rounded-full border border-white/5 bg-(--nx-surface)/80 px-4 py-2 text-xs text-(--nx-text-muted)">
            <span className="size-2 rounded-full bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/60" />
            Consignor Escrow: Guaranteed
            <span className="text-(--nx-text-faint)">|</span>
            <span className="font-medium text-(--nx-primary)">USD ($)</span>
          </div>
        </section>

        {/* ── Tabs ── */}
        <section className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Auction status">
            {TABS.map((t) => {
              const active = tab === t.key
              const n = counts?.[t.count]
              const badge = active
                ? 'bg-(--nx-on-primary)/15 text-(--nx-on-primary)/70'
                : t.key === 'ENDING_SOON'
                  ? 'bg-(--nx-error)/15 text-(--nx-error)'
                  : 'bg-white/5 text-(--nx-text-subtle)'
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTab(t.key)}
                  className={`flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium transition ${
                    active ? 'bg-(--nx-primary) text-(--nx-on-primary) shadow-md shadow-(--nx-primary)/10' : 'bg-(--nx-surface-high)/70 text-(--nx-text) hover:bg-(--nx-surface-high)'
                  }`}
                >
                  {t.label}
                  {t.badge && n !== undefined && <span className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${badge}`}>({n})</span>}
                </button>
              )
            })}
          </div>
          <button
            onClick={() => setSimulateEmpty((v) => !v)}
            aria-pressed={simulateEmpty}
            className={`flex h-9 items-center gap-2 rounded-full border px-4 text-xs transition ${
              simulateEmpty ? 'border-(--nx-primary)/40 bg-(--nx-primary)/10 text-(--nx-secondary)' : 'border-white/5 bg-(--nx-surface-high)/70 text-(--nx-text-muted) hover:text-(--nx-text)'
            }`}
          >
            <Icon name="tune" className="text-base" />
            {simulateEmpty ? 'Exit Empty State Preview' : 'Simulate Filter Empty State'}
          </button>
        </section>

        {/* ── Thanh tìm kiếm & lọc ── */}
        <section className="relative flex flex-col gap-3 rounded-xl border border-white/5 bg-(--nx-surface)/80 p-3">
          <label className="relative block">
            <span className="sr-only">Search auctions</span>
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-(--nx-text-subtle)" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search auctions by maker, period, provenance..."
              className="h-11 w-full rounded-lg border border-white/5 bg-(--nx-neutral)/70 pl-12 pr-4 text-sm text-(--nx-text) outline-none transition placeholder:text-(--nx-text-faint) [color-scheme:dark] focus:border-(--nx-primary)/60"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <FilterSelect
              label="Category"
              className="min-w-[180px] flex-1 lg:flex-none lg:basis-52"
              value={categoryId}
              onChange={resetPage(setCategoryId)}
              options={[{ value: '', label: 'All Categories' }, ...categories.map((c) => ({ value: c.categoryId, label: c.categoryName }))]}
            />
            <FilterSelect
              label="Price range"
              className="min-w-[180px] flex-1 lg:flex-none lg:basis-48"
              value={priceKey}
              onChange={resetPage(setPriceKey)}
              options={priceOptions}
            />
            <FilterSelect<LotCondition | ''>
              label="Condition"
              className="min-w-[150px] flex-1 lg:flex-none lg:basis-36"
              value={condition}
              onChange={resetPage(setCondition)}
              options={[{ value: '', label: 'Condition (All)' }, ...CONDITIONS.map((c) => ({ value: c.key, label: c.label }))]}
            />
            <FilterSelect
              label="Sort"
              className="min-w-[180px] flex-1 lg:flex-none lg:basis-40"
              value={sort}
              onChange={resetPage(setSort)}
              options={SORTS.map((s) => ({ value: s.key, label: `Sort: ${s.label}` }))}
            />
            <button
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`flex h-11 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition ${
                showFilters ? 'border-(--nx-primary)/50 bg-(--nx-primary)/10 text-(--nx-secondary)' : 'border-white/5 bg-(--nx-neutral)/70 text-(--nx-text) hover:border-(--nx-outline)'
              }`}
            >
              <Icon name="tune" className="text-lg" /> Filters
            </button>
            <div className="flex h-11 items-center gap-0.5 rounded-lg border border-white/5 bg-(--nx-neutral)/70 p-1" role="group" aria-label="Layout">
              {(['grid', 'list'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  aria-pressed={view === v}
                  aria-label={v === 'grid' ? 'Grid view' : 'List view'}
                  className={`grid size-8 place-items-center rounded-md transition ${view === v ? 'bg-(--nx-primary)/15 text-(--nx-primary)' : 'text-(--nx-text-subtle) hover:text-(--nx-text)'}`}
                >
                  <Icon name={v === 'grid' ? 'grid_view' : 'view_list'} className="text-lg" />
                </button>
              ))}
            </div>
          </div>

          {showFilters && (
            <div className="flex flex-wrap items-end gap-3 border-t border-white/5 pt-3">
              {(['min', 'max'] as const).map((k) => (
                <label key={k} className="flex min-w-[160px] flex-1 flex-col gap-1.5 sm:flex-none">
                  <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-(--nx-text-subtle)">{k === 'min' ? 'Min price (USD)' : 'Max price (USD)'}</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={draft[k]}
                    onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                    onKeyDown={(e) => e.key === 'Enter' && applyCustomPrice()}
                    placeholder={k === 'min' ? '50,000' : 'No limit'}
                    className="h-10 rounded-lg border border-white/5 bg-(--nx-neutral)/70 px-3 text-sm text-(--nx-text) outline-none [color-scheme:dark] placeholder:text-(--nx-text-faint) focus:border-(--nx-primary)/60"
                  />
                </label>
              ))}
              <button onClick={applyCustomPrice} className="h-10 rounded-lg bg-(--nx-primary) px-5 text-sm font-medium text-(--nx-on-primary) transition hover:bg-(--nx-secondary)">
                Apply
              </button>
              <button
                onClick={() => {
                  setDraft({ min: '', max: '' })
                  setShowFilters(false)
                }}
                className="h-10 rounded-lg px-4 text-sm text-(--nx-text-subtle) transition hover:text-(--nx-text)"
              >
                Cancel
              </button>
            </div>
          )}
        </section>

        {/* ── Bộ lọc đang áp dụng ── */}
        <section className="relative flex flex-wrap items-center justify-between gap-3 px-1">
          {chips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase tracking-[0.12em] text-(--nx-text-subtle)">Active filters:</span>
            {chips.map((c) => (
              <span key={c.key} className={chipCls}>
                {c.label}
                <button onClick={c.onRemove} aria-label={`Remove ${c.label}`} className="grid size-4 shrink-0 place-items-center rounded-full text-(--nx-text-subtle) transition hover:text-(--nx-primary)">
                  <Icon name="close" className="text-[14px]! leading-none!" />
                </button>
              </span>
            ))}
            <button onClick={resetAll} className="text-xs text-(--nx-primary) transition hover:text-(--nx-secondary) hover:underline">
              Reset all
            </button>
          </div>
          ) : (
            <span />
          )}
          <span className="text-xs text-(--nx-text-subtle)">
            Displaying <b className="text-(--nx-text)">{simulateEmpty ? 0 : items.length}</b> of{' '}
            <b className="text-(--nx-text)">{simulateEmpty ? 0 : total}</b> curated lots
          </span>
        </section>

        {/* ── Lưới lot ── */}
        {listState.error && !loading && !simulateEmpty && <Alert>Live auctions are unavailable right now. {listState.error}</Alert>}

        {showEmpty ? (
          <EmptyState onReset={resetAll} />
        ) : loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: Math.min(pageSize, 8) }, (_, i) => (
              <LiveAuctionCardSkeleton key={i} />
            ))}
          </div>
        ) : (
          <div className={view === 'grid' ? 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'flex flex-col gap-4'}>
            {items.map((item) => {
              const watched = watchOverrides[item.auction_id] ?? item.is_watchlisted
              return (
                <LiveAuctionCard
                  key={item.auction_id}
                  item={item}
                  now={now}
                  view={view}
                  watchlisted={watched}
                  onToggleWatch={() => void toggleWatch(item, watched)}
                  onBid={() => openBid(item)}
                  onArchive={() => setArchive(item)}
                />
              )
            })}
          </div>
        )}

        {/* ── Phân trang ── */}
        {!showEmpty && total > 0 && (
          <section className="flex flex-col items-center justify-between gap-4 rounded-xl border border-white/5 bg-(--nx-surface)/80 px-5 py-4 md:flex-row">
            <span className="text-xs text-(--nx-text-subtle)">
              Showing <b className="text-(--nx-text)">{from}–{to}</b> of <b className="text-(--nx-text)">{total}</b> auctions • Page {page} of {totalPages}
            </span>
            <Pagination
              page={page}
              totalPages={totalPages}
              onChange={(p) => {
                setPage(p)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
            <div className="flex items-center gap-3 text-xs text-(--nx-text-subtle)">
              Items per page:
              <FilterSelect
                label="Items per page"
                className="w-20"
                value={String(pageSize)}
                onChange={(v) => {
                  setPageSize(Number(v))
                  setPage(1)
                }}
                options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
              />
            </div>
          </section>
        )}

        {res && !simulateEmpty && (
          <p className="flex items-center justify-center gap-2 text-[11px] text-(--nx-text-faint)">
            <Icon name="verified" className="text-sm text-(--nx-primary)/80" />
            All bids are binding and settled in USD through verified escrow.
          </p>
        )}
      </main>

      <Footer />

      {archive && <div className="nx-font"><LotArchiveModal item={archive} onClose={() => setArchive(null)} /></div>}
      {bidding && (
        <div className="nx-font">
          <ConfirmBidModal item={bidding} onClose={() => setBidding(null)} onPlaced={onBidPlaced} />
        </div>
      )}

      {notice && (
        <div role="status" className="nx-font fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-(--nx-outline) bg-(--nx-surface)/95 px-5 py-2.5 text-sm text-(--nx-text) shadow-2xl shadow-black/60 backdrop-blur">
          {notice}
        </div>
      )}
    </div>
  )
}
