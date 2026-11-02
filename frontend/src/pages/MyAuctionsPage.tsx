import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { Pagination } from '../components/common/Pagination'
import { SellerAuctionRow } from '../components/seller/SellerAuctionRow'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { getErrorMessage } from '../services/apiError'
import { daysUntilLabel } from '../utils/auctionTime'
import type {
  SellerAuctionListResponse,
  SellerAuctionSort,
  SellerAuctionSummary,
  SellerAuctionTab,
} from '../types/sellerAuction'

const PAGE_SIZE = 4

type Result = { key: string; data?: SellerAuctionListResponse; error?: string }

const TABS: { key: SellerAuctionTab; label: string; count: (s: SellerAuctionSummary) => number }[] = [
  { key: 'ALL', label: 'All', count: (s) => s.total },
  { key: 'LIVE', label: 'Live', count: (s) => s.live },
  { key: 'UPCOMING', label: 'Upcoming', count: (s) => s.upcoming },
  { key: 'PENDING_REVIEW', label: 'In Review', count: (s) => s.pending_review ?? 0 },
  { key: 'REJECTED', label: 'Rejected', count: (s) => s.rejected ?? 0 },
  { key: 'DRAFT', label: 'Draft', count: (s) => s.draft },
  { key: 'ENDED', label: 'Ended', count: (s) => s.ended },
  { key: 'CANCELLED', label: 'Cancelled', count: (s) => s.cancelled ?? 0 },
]

const SORTS: { key: SellerAuctionSort; label: string }[] = [
  { key: 'UPCOMING_TIME', label: 'Upcoming time' },
  { key: 'ADDED_TIME', label: 'Added time' },
]

export function MyAuctionsPage() {
  const listRef = useRef<HTMLElement>(null)
  const [tab, setTab] = useState<SellerAuctionTab>('ALL')
  const [sort, setSort] = useState<SellerAuctionSort>('UPCOMING_TIME')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Result | null>(null)
  const [summary, setSummary] = useState<SellerAuctionSummary | null>(null)

  // Số liệu thống kê + số đếm trên tab — tải 1 lần
  useEffect(() => {
    let alive = true
    sellerAuctionService
      .mySummary()
      .then((s) => alive && setSummary(s))
      .catch(() => {
        /* thẻ thống kê hiển thị "–", lỗi chính đã có ở danh sách */
      })
    return () => {
      alive = false
    }
  }, [])

  // Danh sách — tải lại khi đổi tab / sắp xếp / trang / tìm kiếm
  const key = `${tab}|${sort}|${page}|${search}`
  useEffect(() => {
    let alive = true
    sellerAuctionService
      .myAuctions({ tab, sort, page, size: PAGE_SIZE, search })
      .then((data) => alive && setResult({ key, data }))
      .catch((err) => alive && setResult({ key, error: getErrorMessage(err) }))
    return () => {
      alive = false
    }
  }, [key, tab, sort, page, search])

  const loading = !result || result.key !== key
  const auctions = result?.data?.data ?? []
  const pagination = result?.data?.pagination
  const totalPages = pagination?.total_pages ?? 1

  const changeTab = (t: SellerAuctionTab) => {
    setTab(t)
    setPage(1)
  }

  const changeSort = (s: SellerAuctionSort) => {
    setSort(s)
    setPage(1)
  }

  const goPage = (p: number) => {
    setPage(p)
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const dash = '–'

  return (
 <div className="min-h-screen text-stone-200">
      <Navbar />

      <main className="mx-auto w-full max-w-[1280px] px-4 py-10 sm:px-8 lg:px-16">
        {/* Tiêu đề & Nút Create */}
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex flex-col gap-1">
            <Eyebrow>AUCTIONEER CONSOLE</Eyebrow>
            <h1 className="font-display text-4xl font-normal leading-tight text-stone-200 sm:text-5xl">My Auctions</h1>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-stone-400">
              Track and manage every auction you run — live bidding, values, schedules, and drafts in one place.
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              to="/seller/auction/create"
              className="nx-gold flex items-center gap-2 rounded-xs bg-amber-300 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-yellow-950 shadow-md transition hover:bg-amber-200"
            >
              <Icon name="add" className="text-sm" />
              Create Auction
            </Link>
          </div>
        </div>

        {/* 4 Thẻ Thống Kê (Clickable Quick Filters) */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Quick status filters">
          {/* Card: Total */}
          <button
            type="button"
            onClick={() => changeTab('ALL')}
            className={`relative overflow-hidden rounded-xl border p-6 text-left transition duration-200 ${
              tab === 'ALL'
                ? 'border-amber-300/80 bg-amber-400/5 ring-1 ring-amber-300/30'
                : 'border-zinc-800/60 bg-[#111a2e] hover:border-zinc-700'
            }`}
          >
            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Total Auctions</p>
                <p className="mt-3 font-display text-5xl font-medium text-stone-100">{summary?.total ?? dash}</p>
              </div>
              <span
                className={`grid size-11 place-items-center rounded-xl border ${
                  tab === 'ALL'
                    ? 'border-amber-300/60 bg-amber-300/10 text-amber-300'
                    : 'border-zinc-800/60 bg-white/5 text-[#e8a92e]'
                }`}
              >
                <Icon name="bar_chart" className="text-xl" />
              </span>
            </div>
            <div className="relative mt-5 flex items-center gap-2 text-xs">
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-400">
                ▲ {summary?.new_this_month ?? dash} new
              </span>
              <span className="text-stone-500">added this month</span>
            </div>
          </button>

          {/* Card: Live now */}
          <button
            type="button"
            onClick={() => changeTab('LIVE')}
            className={`relative overflow-hidden rounded-xl border p-6 text-left transition duration-200 ${
              tab === 'LIVE'
                ? 'border-red-500/80 bg-red-500/5 ring-1 ring-red-500/30'
                : 'border-zinc-800/60 bg-[#111a2e] hover:border-zinc-700'
            }`}
          >
            <div className="relative flex items-start justify-between">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-400">
                  Live Now
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-75" />
                    <span className="relative inline-flex size-2 rounded-full bg-red-500" />
                  </span>
                </p>
                <p className="mt-3 font-display text-5xl font-medium text-stone-100">{summary?.live ?? dash}</p>
                <p className="mt-2 text-xs text-stone-500">auctions accepting bids</p>
              </div>
              <span
                className={`grid size-11 place-items-center rounded-xl border ${
                  tab === 'LIVE'
                    ? 'border-red-500/60 bg-red-500/10 text-red-400'
                    : 'border-zinc-800/60 bg-white/5 text-[#e8a92e]'
                }`}
              >
                <Icon name="schedule" className="text-xl" />
              </span>
            </div>
          </button>

          {/* Card: Upcoming */}
          <button
            type="button"
            onClick={() => changeTab('UPCOMING')}
            className={`relative overflow-hidden rounded-xl border p-6 text-left transition duration-200 ${
              tab === 'UPCOMING'
                ? 'border-sky-400/80 bg-sky-500/5 ring-1 ring-sky-400/30'
                : 'border-zinc-800/60 bg-[#111a2e] hover:border-zinc-700'
            }`}
          >
            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Upcoming</p>
                <p className="mt-3 font-display text-5xl font-medium text-stone-100">{summary?.upcoming ?? dash}</p>
                <p className="mt-2 text-xs text-stone-500">
                  next opens{' '}
                  <span className="font-semibold text-stone-100">
                    {summary?.next_open_time ? daysUntilLabel(summary.next_open_time).toLowerCase() : dash}
                  </span>
                </p>
              </div>
              <span
                className={`grid size-11 place-items-center rounded-xl border ${
                  tab === 'UPCOMING'
                    ? 'border-sky-400/60 bg-sky-500/10 text-sky-300'
                    : 'border-zinc-800/60 bg-white/5 text-[#e8a92e]'
                }`}
              >
                <Icon name="calendar_month" className="text-xl" />
              </span>
            </div>
          </button>

          {/* Card: Drafts */}
          <button
            type="button"
            onClick={() => changeTab('DRAFT')}
            className={`relative overflow-hidden rounded-xl border p-6 text-left transition duration-200 ${
              tab === 'DRAFT'
                ? 'border-amber-300/80 bg-amber-400/5 ring-1 ring-amber-300/30'
                : 'border-zinc-800/60 bg-[#111a2e] hover:border-zinc-700'
            }`}
          >
            <div className="relative flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">Drafts</p>
                <p className="mt-3 font-display text-5xl font-medium text-stone-100">{summary?.draft ?? dash}</p>
                <p className="mt-2 text-xs text-stone-500">Auctions in preparation</p>
              </div>
              <span
                className={`grid size-11 place-items-center rounded-xl border ${
                  tab === 'DRAFT'
                    ? 'border-amber-300/60 bg-amber-300/10 text-amber-300'
                    : 'border-zinc-800/60 bg-white/5 text-[#e8a92e]'
                }`}
              >
                <Icon name="edit_note" className="text-xl" />
              </span>
            </div>
          </button>
        </section>

        {/* Thanh Tab lọc + Ô Tìm kiếm + Bộ Sắp xếp */}
        <div className="mt-10 grid min-w-0 grid-cols-1 items-center gap-3 rounded-xl border border-zinc-800/60 bg-stone-900 p-3 xl:grid-cols-[minmax(240px,1fr)_auto_168px] xl:gap-4">
          {/* Ô tìm kiếm */}
          <label className="flex min-w-0 items-center gap-2 rounded-lg bg-stone-950 px-4 py-3 text-stone-400">
            <Icon name="search" className="text-lg" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search by title, product, category, or ID..."
              className="min-w-0 flex-1 bg-transparent text-sm text-stone-100 outline-none placeholder:text-stone-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setPage(1)
                }}
                className="text-stone-500 transition hover:text-stone-300"
                title="Clear search"
              >
                <Icon name="close" className="text-sm" />
              </button>
            )}
          </label>

          {/* Dải nút Tab Filter */}
          <div
            role="tablist"
            aria-label="Filter auctions"
            className="flex min-w-0 gap-1.5 overflow-x-auto py-0.5 xl:overflow-visible"
          >
            {TABS.map((t) => {
              const active = t.key === tab
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => changeTab(t.key)}
                  className={`shrink-0 rounded-md px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wide transition ${
                    active
                      ? 'bg-amber-300 text-yellow-950 shadow-sm'
                      : 'border border-zinc-800/60 text-stone-400 hover:border-zinc-600 hover:text-stone-100'
                  }`}
                >
                  {t.label} ({summary ? t.count(summary) : 0})
                </button>
              )
            })}
          </div>

          {/* Sắp xếp */}
          <select
            aria-label="Sort auctions"
            value={sort}
            onChange={(e) => changeSort(e.target.value as SellerAuctionSort)}
            className="w-full rounded-lg border border-zinc-800/60 bg-stone-950 px-4 py-3 text-sm font-medium text-stone-300 outline-none focus:border-amber-300/50 xl:w-[168px]"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* Danh sách Auction */}
        <section ref={listRef} aria-busy={loading} className="mt-5 scroll-mt-28">
          {result?.error ? (
            <div className="rounded-xl border border-zinc-800/60 bg-stone-950 p-5">
              <Alert>Could not load your auctions. {result.error}</Alert>
            </div>
          ) : !result || loading ? (
            <ListSkeleton />
          ) : auctions.length === 0 ? (
            /* Contextual Empty State */
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-zinc-800/60 bg-stone-950 px-6 py-16 text-center">
              {search ? (
                <>
                  <div className="grid size-12 place-items-center rounded-full bg-stone-900 text-stone-400">
                    <Icon name="search_off" className="text-2xl" />
                  </div>
                  <p className="text-base font-medium text-stone-200">No Matching Auctions</p>
                  <p className="max-w-md text-xs text-stone-400">
                    No auctions found matching &quot;{search}&quot;. Try adjusting your search keyword or clearing the filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="mt-2 rounded-xs border border-zinc-700 px-4 py-2 text-xs font-semibold text-stone-300 hover:border-amber-300 hover:text-amber-300"
                  >
                    Clear Search
                  </button>
                </>
              ) : tab === 'DRAFT' ? (
                <>
                  <div className="grid size-12 place-items-center rounded-full bg-stone-900 text-amber-300/70">
                    <Icon name="edit_note" className="text-2xl" />
                  </div>
                  <p className="text-base font-medium text-stone-200">No Draft Auctions</p>
                  <p className="max-w-md text-xs text-stone-400">
                    You don&apos;t have any draft auctions. You can start setting up an auction from your inventory and save it
                    as a draft to finalize later.
                  </p>
                  <Link
                    to="/seller/auction/create"
                    className="nx-gold mt-3 inline-flex items-center gap-2 rounded-xs bg-amber-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-yellow-950 transition hover:bg-amber-200"
                  >
                    <Icon name="add" className="text-sm" />
                    Create Draft Auction
                  </Link>
                </>
              ) : tab === 'LIVE' ? (
                <>
                  <div className="grid size-12 place-items-center rounded-full bg-stone-900 text-red-400/70">
                    <Icon name="schedule" className="text-2xl" />
                  </div>
                  <p className="text-base font-medium text-stone-200">No Live Auctions</p>
                  <p className="max-w-md text-xs text-stone-400">
                    There are no auctions currently active and accepting bids.
                  </p>
                </>
              ) : tab === 'UPCOMING' ? (
                <>
                  <div className="grid size-12 place-items-center rounded-full bg-stone-900 text-sky-400/70">
                    <Icon name="calendar_month" className="text-2xl" />
                  </div>
                  <p className="text-base font-medium text-stone-200">No Scheduled Auctions</p>
                  <p className="max-w-md text-xs text-stone-400">
                    You have no upcoming scheduled auctions waiting to open.
                  </p>
                  <Link
                    to="/seller/auction/create"
                    className="nx-gold mt-3 inline-flex items-center gap-2 rounded-xs bg-amber-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-yellow-950 transition hover:bg-amber-200"
                  >
                    <Icon name="add" className="text-sm" />
                    Schedule an Auction
                  </Link>
                </>
              ) : tab === 'ENDED' ? (
                <>
                  <div className="grid size-12 place-items-center rounded-full bg-stone-900 text-stone-400">
                    <Icon name="history" className="text-2xl" />
                  </div>
                  <p className="text-base font-medium text-stone-200">No Ended Auctions</p>
                  <p className="max-w-md text-xs text-stone-400">
                    Closed auctions will appear here with final hammer prices and settlement details.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm text-stone-300">No auctions in this view yet.</p>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {auctions.map((a) => (
                <SellerAuctionRow key={a.auction_id} auction={a} />
              ))}
            </div>
          )}

          {!result?.error && pagination && totalPages > 1 && (
            <div className="mt-6 flex flex-col items-center justify-between gap-4 text-xs text-stone-500 sm:flex-row">
              <p>
                Showing {auctions.length} of {pagination.total_items} auctions
              </p>
              <Pagination page={page} totalPages={totalPages} onChange={goPage} />
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  )
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      {Array.from({ length: PAGE_SIZE }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-xl border border-zinc-800/60 bg-stone-950 p-5">
          <div className="size-28 animate-pulse rounded-xl bg-stone-900" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-4 w-1/2 animate-pulse rounded bg-stone-900" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-stone-900" />
            <div className="h-8 w-2/3 animate-pulse rounded bg-stone-900" />
          </div>
        </div>
      ))}
    </div>
  )
}
