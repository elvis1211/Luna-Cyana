import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { getErrorMessage } from '../services/apiError'
import { formatOpenDate } from '../utils/auctionTime'
import { formatUsd } from '../utils/format'
import type { SellerAuction } from '../types/sellerAuction'

export function SellerAuctionDetailPage() {
  const { auctionId = '' } = useParams()
  const [auction, setAuction] = useState<SellerAuction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    sellerAuctionService.myAuctions({ search: auctionId, page: 1, size: 1 })
      .then((result) => {
        if (!active) return
        const match = result.data.find((item) => item.auction_id === auctionId)
        setAuction(match ?? null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [auctionId])

  return (
    <div className="min-h-screen bg-neutral-900">
      <Navbar />
      <main className="mx-auto min-h-[65vh] w-full max-w-[1280px] px-4 py-10 sm:px-8 lg:px-16">
        <Link to="/seller/auctions" className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-400 transition hover:text-amber-300">
          <Icon name="arrow_back" className="text-base" /> My Auctions
        </Link>
        {loading ? (
          <div className="mt-8 animate-pulse rounded-xl border border-zinc-800 bg-stone-900 p-8">
            <div className="h-6 w-1/3 rounded bg-stone-800" />
            <div className="mt-5 h-4 w-2/3 rounded bg-stone-800" />
          </div>
        ) : error ? (
          <div className="mt-8"><Alert>Could not load this auction. {error}</Alert></div>
        ) : !auction ? (
          <div className="mt-8 rounded-xl border border-zinc-800 bg-stone-900 p-8">
            <h1 className="font-display text-3xl text-stone-100">Auction not found</h1>
            <p className="mt-2 text-sm text-stone-400">Auction {auctionId} is unavailable or you do not have access to it.</p>
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap items-start justify-between gap-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">Seller auction · {auction.auction_id}</p>
                <h1 className="mt-3 max-w-4xl font-display text-3xl text-stone-100 sm:text-5xl">{auction.title}</h1>
                <p className="mt-3 text-sm text-stone-400">{auction.category} · {auction.location} · {auction.lot_count} lots</p>
              </div>
              <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">{auction.status}</span>
            </div>
            <section className="mt-8 grid gap-px overflow-hidden rounded-xl border border-zinc-800 bg-zinc-800 sm:grid-cols-2 lg:grid-cols-4">
              <Detail label="Format" value={auction.format.replaceAll('_', ' ')} />
              <Detail label="Opening" value={formatOpenDate(auction.start_time)} />
              <Detail label="Estimate" value={`${formatUsd(auction.estimate_low)} – ${formatUsd(auction.estimate_high)}`} />
              <Detail label={auction.status === 'ACTIVE' ? 'Current high bid' : 'Lots'} value={auction.status === 'ACTIVE' ? formatUsd(auction.current_bid ?? 0) : String(auction.lot_count)} />
              <Detail label="Bids" value={String(auction.bid_count)} />
              <Detail label="Bidders" value={String(auction.bidder_count)} />
              <Detail label="Ends" value={formatOpenDate(auction.end_time)} />
              <Detail label="Added" value={formatOpenDate(auction.created_at)} />
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-stone-900 p-5 sm:p-6">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-stone-500">{label}</p>
      <p className="mt-2 text-sm font-medium capitalize text-stone-100">{value}</p>
    </div>
  )
}
