import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Alert } from '../components/common/Alert'
import { Pagination } from '../components/common/Pagination'
import { BidRow } from '../components/bid/BidRow'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { bidService } from '../services/bidService'
import { getErrorMessage } from '../services/apiError'
import type { BidStatus, BidSummary, MyBidsResponse } from '../types/bid'

const PAGE_SIZE = 5

type Result = { page: number; status: BidStatus | ''; keyword: string; data?: MyBidsResponse; error?: string }

/** Các lựa chọn trong dropdown lọc theo trạng thái ('' = tất cả) */
const FILTERS: { value: BidStatus | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'LEADING', label: 'Leading' },
  { value: 'OUTBID', label: 'Outbid' },
  { value: 'WON', label: 'Won' },
  { value: 'LOST', label: 'Lost' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

const STATS: { key: keyof BidSummary; label: string; dot: string }[] = [
  { key: 'active', label: 'Active', dot: 'bg-sky-400' },
  { key: 'leading', label: 'Leading', dot: 'bg-amber-300' },
  { key: 'outbid', label: 'Outbid', dot: 'bg-red-400' },
  { key: 'won', label: 'Won', dot: 'bg-emerald-400' },
]

export function BidHistoryPage() {
  const { user } = useAuth()
  const listRef = useRef<HTMLElement>(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<BidStatus | ''>('')
  const [searchInput, setSearchInput] = useState('')
  const [keyword, setKeyword] = useState('') // giá trị đã debounce, dùng để gọi API
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [summary, setSummary] = useState<BidSummary | null>(null)
  // Tăng lên để tải lại danh sách + thống kê (vd. sau khi bật auto-bid, server có thể đã đặt giá thay mình)
  const [refreshKey, setRefreshKey] = useState(0)
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), [])

  // Số liệu 4 thẻ thống kê — tải lại mỗi khi refreshKey đổi
  useEffect(() => {
    let alive = true
    bidService
      .mySummary()
      .then((s) => alive && setSummary(s))
      .catch(() => {
        /* thẻ thống kê hiển thị "–", lỗi chính đã có ở danh sách */
      })
    return () => {
      alive = false
    }
  }, [refreshKey])

  // Đóng dropdown khi bấm ra ngoài hoặc nhấn Esc
  useEffect(() => {
    if (!filterOpen) return
    const onDown = (e: MouseEvent) => {
      if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFilterOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [filterOpen])

  // Debounce ô tìm kiếm 350ms, đổi từ khoá thì quay về trang 1
  useEffect(() => {
    const t = setTimeout(() => {
      const k = searchInput.trim()
      setKeyword((prev) => {
        if (prev !== k) setPage(1)
        return k
      })
    }, 350)
    return () => clearTimeout(t)
  }, [searchInput])

  // Danh sách — tải lại mỗi khi đổi trang hoặc refreshKey đổi (giữ nguyên danh sách cũ, không nháy skeleton)
  useEffect(() => {
    let alive = true
    bidService
      .myBids({ page, size: PAGE_SIZE, status: status || undefined, keyword: keyword || undefined })
      .then((data) => alive && setResult({ page, status, keyword, data }))
      .catch(
        (err) =>
          alive &&
          // Tải lại ngầm bị lỗi thì giữ danh sách đang hiển thị, chỉ báo lỗi khi chưa có dữ liệu
          setResult((prev) =>
            prev?.data && prev.page === page && prev.status === status && prev.keyword === keyword
              ? prev
              : { page, status, keyword, error: getErrorMessage(err) },
          ),
      )
    return () => {
      alive = false
    }
  }, [page, status, keyword, refreshKey])

  const loading = !result || result.page !== page || result.status !== status || result.keyword !== keyword
  const bids = result?.data?.data ?? []
  const totalPages = result?.data?.pagination.total_pages ?? 1

  const changeStatus = (v: BidStatus | '') => {
    setStatus(v)
    setPage(1)
    setFilterOpen(false)
  }

  const filtered = Boolean(status || keyword)
  const clearFilters = () => {
    setStatus('')
    setSearchInput('')
    setKeyword('')
    setPage(1)
  }

  const goPage = (p: number) => {
    setPage(p)
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
 <div className="min-h-screen">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        {/* Tiêu đề */}
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-4xl font-normal leading-tight text-stone-200 text-balance">Bidding History</h1>
          {user && <p className="text-sm text-stone-400">Signed in as {user.user_name}</p>}
        </div>

        {/* Thống kê */}
        <section
          aria-label="Bid summary"
          className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-zinc-800/60 py-5 md:grid-cols-4"
        >
          {STATS.map((s) => (
            <div key={s.key} className="flex items-center gap-3">
              <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${s.dot}`} />
              <div>
                <p className="text-[26px] font-semibold leading-none tabular-nums text-stone-100">
                  {summary ? summary[s.key] : '–'}
                </p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-stone-400">{s.label}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Thanh lọc + tìm kiếm */}
        <nav
          aria-label="Bid filters"
          className="mt-7 flex w-full flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center"
        >
          <div ref={filterRef} className="relative w-full shrink-0 sm:w-auto">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((o) => !o)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-5 py-2.5 text-sm tracking-tight transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:w-auto sm:min-w-44 sm:text-base ${
                status
                  ? 'bg-amber-300 font-bold text-black hover:bg-amber-200'
                  : 'border border-zinc-800/80 bg-stone-900 font-medium text-stone-200 hover:border-zinc-700 hover:bg-stone-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                >
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                {FILTERS.find((f) => f.value === status)?.label}
              </span>
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`size-4 transition-transform ${filterOpen ? 'rotate-180' : ''}`}
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {filterOpen && (
              <ul
                role="listbox"
                aria-label="Filter by status"
                className="absolute left-0 top-full z-20 mt-2 w-full min-w-44 overflow-hidden rounded-xl border border-zinc-800/80 bg-stone-900 py-1.5 shadow-xl shadow-black/40"
              >
                {FILTERS.map((f) => {
                  const active = status === f.value
                  return (
                    <li key={f.label} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => changeStatus(f.value)}
                        className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-stone-800 focus-visible:bg-stone-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-300 ${
                          active ? 'font-semibold text-amber-300' : 'text-stone-200'
                        }`}
                      >
                        {f.label}
                        {active && (
                          <svg
                            aria-hidden
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="size-4"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <div className="relative w-full shrink-0 sm:w-80 lg:w-96">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            <input
              id="lot-search"
              aria-label="Search bids by lot number or title"
              type="search"
              autoComplete="off"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by lot number or title"
              className="w-full rounded-xl border border-zinc-800/80 bg-stone-900 py-2.5 pl-10 pr-4 text-sm text-stone-100 outline-none transition placeholder:text-stone-500 focus:border-amber-300/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300/60"
            />
          </div>
        </nav>

        {/* Danh sách */}
        <section
          ref={listRef}
          aria-busy={loading}
          className="mt-7 scroll-mt-28"
        >
          {result?.error ? (
            <div>
              <Alert>We couldn’t load your bids. {result.error}</Alert>
              <button
                type="button"
                onClick={() => {
                  setResult(null)
                  refresh()
                }}
                className="mt-4 rounded-lg border border-zinc-700 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-stone-200 transition hover:border-amber-300/60 hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              >
                Try again
              </button>
            </div>
          ) : !result ? (
            <ListSkeleton />
          ) : bids.length === 0 && !loading ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-zinc-800/60 bg-stone-950 px-6 py-16 text-center">
              <p className="text-sm text-stone-300">
                {filtered ? 'No bids match these filters.' : <>You haven&apos;t placed any bids yet.</>}
              </p>
              {filtered ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  Clear filters
                </button>
              ) : (
                <Link
                  to="/buyer/home#trending"
                  className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  Browse live auctions
                </Link>
              )}
            </div>
          ) : (
            <div
              className={`flex flex-col gap-4 transition-opacity ${loading ? 'pointer-events-none opacity-50' : 'opacity-100'}`}
            >
              {bids.map((b) => (
                <BidRow key={b.auction_id} bid={b} onChanged={refresh} />
              ))}
            </div>
          )}
        </section>

        {/* Phân trang */}
        {!result?.error && (
          <div className="mt-7">
            <Pagination page={page} totalPages={totalPages} onChange={goPage} />
          </div>
        )}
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
          <div className="size-24 animate-pulse rounded-md bg-stone-900" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-4 w-1/2 animate-pulse rounded bg-stone-900" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-stone-900" />
          </div>
          <div className="hidden h-32 w-80 animate-pulse rounded-lg bg-stone-900 lg:block" />
        </div>
      ))}
    </div>
  )
}