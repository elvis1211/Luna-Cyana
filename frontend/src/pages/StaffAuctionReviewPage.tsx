import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Eyebrow } from '../components/common/Eyebrow'
import { Pagination } from '../components/common/Pagination'
import { ProductImage } from '../components/common/ProductImage'
import { getErrorMessage } from '../services/apiError'
import { staffAuctionService } from '../services/staffAuctionService'
import type { AuctionReview, AuctionReviewListResponse, AuctionReviewStatus } from '../types/staffAuction'
import { formatDateTime, formatVnd } from '../utils/format'

const PAGE_SIZE = 10

const TABS: { key: AuctionReviewStatus; label: string }[] = [
  { key: 'PENDING_REVIEW', label: 'Waiting for review' },
  { key: 'REJECTED', label: 'Rejected' },
]

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-widest text-stone-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-stone-200">{value}</dd>
    </div>
  )
}

function ReviewCard({ auction }: { auction: AuctionReview }) {
  return (
    <article className="grid grid-cols-1 gap-5 rounded-xl border border-zinc-800/60 bg-stone-900 p-5 md:grid-cols-[160px_minmax(0,1fr)]">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-stone-950">
        <ProductImage src={auction.image_urls[0]} alt={auction.product_name} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            {auction.category ?? 'Uncategorized'} · #{auction.auction_id}
          </p>
          <h2 className="mt-1 break-words font-display text-2xl text-stone-100">{auction.title}</h2>
          <p className="mt-1 break-words text-sm text-stone-400">
            {auction.product_name}{auction.brand ? ` · ${auction.brand}` : ''} · Seller: {auction.seller_name ?? 'Unknown'}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Spec label="Starting price" value={formatVnd(auction.starting_price)} />
          <Spec label="Starts" value={formatDateTime(auction.start_time)} />
          <Spec label="Submitted" value={formatDateTime(auction.created_at)} />
        </dl>
        {auction.reject_reason && (
          <p className="break-words rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300">
            Rejected{auction.reviewed_at ? ` on ${formatDateTime(auction.reviewed_at)}` : ''}: {auction.reject_reason}
          </p>
        )}
        <div>
          <Link
            to={`/staff/auctions/${encodeURIComponent(auction.auction_id)}`}
            className="nx-gold inline-flex min-h-11 items-center rounded-md bg-amber-300 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-yellow-950 transition hover:bg-amber-200"
          >
            {auction.status === 'PENDING_REVIEW' ? 'Review' : 'View details'}
          </Link>
        </div>
      </div>
    </article>
  )
}

export function StaffAuctionReviewPage() {
  const [tab, setTab] = useState<AuctionReviewStatus>('PENDING_REVIEW')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<AuctionReviewListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Thông báo thành công từ trang chi tiết đi kèm theo điều hướng
  const location = useLocation()
  const navigate = useNavigate()
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  // Xoá state khỏi history để F5 không hiện lại thông báo cũ
  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  useEffect(() => {
    let active = true
    staffAuctionService
      .listAuctions({ status: tab, page, size: PAGE_SIZE })
      .then((data) => {
        if (!active) return
        // Xử lý hết dòng của trang cuối thì lùi về trang trước
        if (data.data.length === 0 && page > 1) {
          setPage(page - 1)
          return
        }
        setResult(data)
        setError(null)
        setLoading(false)
      })
      .catch((cause) => {
        if (!active) return
        setError(getErrorMessage(cause))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, page])

  function changeTab(next: AuctionReviewStatus) {
    if (next === tab) return
    setTab(next)
    setPage(1)
    setResult(null)
    setLoading(true)
    setNotice(null)
  }

  return (
    <>
      <header className="flex flex-col gap-2">
        <Eyebrow>STAFF CONSOLE</Eyebrow>
        <h1 className="font-display text-4xl font-normal leading-12 text-stone-200">Auction Review</h1>
        <p className="text-sm leading-5 text-stone-300">Buyers only see an auction after it is approved here.</p>
      </header>

      <div role="tablist" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => changeTab(item.key)}
            className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
              tab === item.key ? 'border-amber-300/60 bg-amber-300/10 text-amber-300' : 'border-zinc-800/60 text-stone-400 hover:text-stone-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {notice && <Alert kind="success">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}

      {loading ? (
        <p className="text-sm text-stone-400">Loading auctions…</p>
      ) : result && result.data.length > 0 ? (
        <section className="flex flex-col gap-4">
          {result.data.map((auction) => (
            <ReviewCard key={auction.auction_id} auction={auction} />
          ))}
          <Pagination page={result.pagination.page} totalPages={result.pagination.total_pages} onChange={setPage} />
        </section>
      ) : !error ? (
        <p className="rounded-xl border border-zinc-800/60 bg-stone-900 p-8 text-center text-sm text-stone-400">
          {tab === 'PENDING_REVIEW' ? 'No auctions are waiting for review.' : 'No rejected auctions.'}
        </p>
      ) : null}
    </>
  )
}
