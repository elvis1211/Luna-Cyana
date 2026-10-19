import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Alert } from '../components/common/Alert'
import { Eyebrow } from '../components/common/Eyebrow'
import { Pagination } from '../components/common/Pagination'
import { BidRow } from '../components/bid/BidRow'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { bidService } from '../services/bidService'
import { getErrorMessage } from '../services/apiError'
import type { BidSummary, MyBidsResponse } from '../types/bid'

const PAGE_SIZE = 5

type Result = { page: number; data?: MyBidsResponse; error?: string }

const STATS: { key: keyof BidSummary; label: string; dot: string }[] = [
  { key: 'active', label: 'Active Bids', dot: 'bg-sky-400' },
  { key: 'leading', label: 'Leading', dot: 'bg-amber-300' },
  { key: 'outbid', label: 'Outbid', dot: 'bg-red-400' },
  { key: 'won', label: 'Won', dot: 'bg-emerald-400' },
]

export function BidHistoryPage() {
  const { user } = useAuth()
  const listRef = useRef<HTMLElement>(null)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Result | null>(null)
  const [summary, setSummary] = useState<BidSummary | null>(null)
  // Tăng lên để tải lại danh sách + thống kê (vd. sau khi bật auto-bid, server có thể đã đặt giá thay mình)
  const [refreshKey, setRefreshKey] = useState(0)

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

  // Danh sách — tải lại mỗi khi đổi trang hoặc refreshKey đổi (giữ nguyên danh sách cũ, không nháy skeleton)
  useEffect(() => {
    let alive = true
    bidService
      .myBids({ page, size: PAGE_SIZE })
      .then((data) => alive && setResult({ page, data }))
      .catch(
        (err) =>
          alive &&
          // Tải lại ngầm bị lỗi thì giữ danh sách đang hiển thị, chỉ báo lỗi khi chưa có dữ liệu
          setResult((prev) => (prev?.data && prev.page === page ? prev : { page, error: getErrorMessage(err) })),
      )
    return () => {
      alive = false
    }
  }, [page, refreshKey])

  const loading = !result || result.page !== page
  const bids = result?.data?.data ?? []
  const totalPages = result?.data?.pagination.total_pages ?? 1

  const goPage = (p: number) => {
    setPage(p)
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-neutral-900">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        {/* Tiêu đề */}
        <div className="flex flex-col gap-1">
          <Eyebrow>MY BIDS • ARCHIVE</Eyebrow>
          <h1 className="font-display text-4xl font-normal leading-tight text-stone-200">Bidding History</h1>
          <p className="mt-1 text-sm text-stone-400">
            All auctions you have participated in{user ? ` — ${user.user_name}` : ''}
          </p>
        </div>

        {/* Thống kê */}
        <section className="mt-7 grid grid-cols-2 gap-4 md:grid-cols-4">
          {STATS.map((s) => (
            <div
              key={s.key}
              className="flex items-center gap-3 rounded-lg border border-zinc-800/60 bg-stone-900 p-5"
            >
              <span className={`size-2.5 shrink-0 rounded-full ${s.dot}`} />
              <div>
                <p className="text-[26px] font-semibold leading-none tabular-nums text-stone-100">
                  {summary ? summary[s.key] : '–'}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">{s.label}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Danh sách */}
        <section
          ref={listRef}
          aria-busy={loading}
          className="mt-7 scroll-mt-28"
        >
          {result?.error ? (
            <div className="rounded-xl border border-zinc-800/60 bg-stone-950 p-5">
              <Alert>Could not load your bids. {result.error}</Alert>
            </div>
          ) : !result ? (
            <ListSkeleton />
          ) : bids.length === 0 && !loading ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-zinc-800/60 bg-stone-950 px-6 py-16 text-center">
              <p className="text-sm text-stone-300">You haven&apos;t placed any bids yet.</p>
              <Link
                to="/buyer/home#sessions"
                className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline"
              >
                Browse live auctions
              </Link>
            </div>
          ) : (
            <div
              className={`flex flex-col gap-4 transition-opacity ${loading ? 'opacity-50' : 'opacity-100'}`}
            >
              {bids.map((b) => (
                <BidRow key={b.auction_id} bid={b} onChanged={() => setRefreshKey((k) => k + 1)} />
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
