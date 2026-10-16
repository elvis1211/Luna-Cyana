import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { ProductImage } from '../components/common/ProductImage'
import { useCountdown } from '../hooks/useCountdown'
import { auctionService } from '../services/auctionService'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { MOCK_WATCH_GALLERY_IMAGES } from '../services/mock-api/mockAssets'
import { getErrorMessage } from '../services/apiError'
import { formatOpenDate } from '../utils/auctionTime'
import { formatUsd, pad2 } from '../utils/format'
import type { SellerAuction } from '../types/sellerAuction'

const STATUS_LABEL: Record<SellerAuction['status'], string> = {
  ACTIVE: 'Active bidding',
  SCHEDULED: 'Upcoming',
  DRAFT: 'Draft',
  ENDED: 'Ended',
  CANCELLED: 'Cancelled',
}

export function SellerAuctionDetailPage() {
  const { auctionId = '' } = useParams()
  const [auction, setAuction] = useState<SellerAuction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      sellerAuctionService.myAuctions({ search: auctionId, page: 1, size: 1 }),
      auctionService.detail(auctionId).catch(() => null),
    ])
      .then(([result, auctionDetail]) => {
        if (!active) return
        const sellerAuction = result.data.find((item) => item.auction_id === auctionId)
        setAuction(sellerAuction && auctionDetail
          ? { ...sellerAuction, starting_price: auctionDetail.starting_price }
          : sellerAuction ?? null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [auctionId])

  return (
    <div className="min-h-screen bg-neutral-950 text-stone-200">
      <Navbar />
      <main className="mx-auto min-h-[65vh] w-full max-w-[1440px] px-4 py-7 sm:px-8 lg:px-12">
        <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <Link to="/seller/auctions" className="transition hover:text-[#F2CA50]">My Auctions</Link>
          <Icon name="chevron_right" className="text-sm" />
          <span className="text-[#F2CA50]">Auction Details</span>
          <span className="rounded-sm bg-[#1C1B1B] px-2 py-1 font-mono text-[10px] text-stone-400">{auctionId}</span>
        </nav>

        {loading ? (
          <DetailSkeleton />
        ) : error ? (
          <Alert>Could not load this auction. {error}</Alert>
        ) : !auction ? (
          <section className="rounded-xl border border-zinc-800 bg-[#1C1B1B] p-8">
            <h1 className="font-display text-3xl text-stone-100">Auction not found</h1>
            <p className="mt-2 text-sm text-stone-400">Auction {auctionId} is unavailable or you do not have access to it.</p>
            <Link to="/seller/auctions" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#F2CA50] hover:text-amber-200">
              <Icon name="arrow_back" className="text-base" /> Back to My Auctions
            </Link>
          </section>
        ) : (
          <AuctionContent auction={auction} />
        )}
      </main>
      <Footer />
    </div>
  )
}

function AuctionContent({ auction }: { auction: SellerAuction }) {
  const [selectedImage, setSelectedImage] = useState(0)
  const [galleryStart, setGalleryStart] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const auctionImages = auction.image_urls?.length ? auction.image_urls : auction.image_url ? [auction.image_url] : []
  const images = import.meta.env.DEV && auctionImages.length < 2
    ? MOCK_WATCH_GALLERY_IMAGES
    : auctionImages
  const visibleImages = images.slice(galleryStart, galleryStart + 5)
  const canManage = auction.status === 'DRAFT' || (auction.status === 'SCHEDULED' && Date.parse(auction.start_time) > Date.now())
  const currentBid = auction.current_bid ?? auction.hammer_price
  const startingPrice = auction.starting_price != null ? formatUsd(auction.starting_price) : '—'
  const moveGallery = (direction: 'previous' | 'next') => {
    const pageStart = direction === 'next'
      ? Math.min(images.length - 5, (Math.floor(galleryStart / 5) + 1) * 5)
      : Math.max(0, Math.floor((galleryStart - 1) / 5) * 5)
    setGalleryStart(pageStart)
    setSelectedImage(pageStart)
  }

  useEffect(() => {
    if (!zoomOpen) return
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && setZoomOpen(false)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [zoomOpen])

  return (
    <>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div className="max-w-4xl">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em]">
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-[#F2CA50]/10 px-2 py-1 text-[#F2CA50]">
              <span className={`size-1.5 rounded-full ${auction.status === 'ACTIVE' ? 'bg-[#F2CA50]' : 'bg-stone-500'}`} />
              {STATUS_LABEL[auction.status]}
            </span>
            <span className="text-stone-600">•</span>
            <span className="text-stone-400">Auction ID: {auction.auction_id}</span>
            <span className="text-stone-600">•</span>
            <span className="text-stone-400">{auction.lot_count} lots</span>
          </div>
          <h1 className="font-display text-3xl leading-tight text-stone-100 sm:text-4xl lg:text-5xl">{auction.title}</h1>
          <p className="mt-3 text-sm text-stone-400">{auction.category} <span className="px-1.5 text-stone-600">•</span> {auction.location} <span className="px-1.5 text-stone-600">•</span> {auction.format.replaceAll('_', ' ')}</p>
        </div>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <button
            type="button"
            disabled={!canManage}
            title={canManage ? 'Configure this auction' : 'Configuration is locked after the auction starts'}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-[#F2CA50]/50 bg-[#F2CA50] px-4 text-xs font-semibold uppercase tracking-wider text-neutral-950 transition-colors hover:bg-amber-200 disabled:cursor-not-allowed disabled:border-zinc-700 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:hover:bg-zinc-800 sm:flex-none"
          >
            <Icon name="tune" className="text-base" /> Configure Auction
          </button>
          <button
            type="button"
            disabled={!canManage}
            title={canManage ? 'Cancel this auction' : 'Cancellation is locked after the auction starts'}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-[#F2CA50]/50 bg-transparent px-4 text-xs font-semibold uppercase tracking-wider text-[#F2CA50] transition-colors hover:bg-[#F2CA50] hover:text-neutral-950 disabled:cursor-not-allowed disabled:border-zinc-700 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:hover:bg-zinc-800 disabled:hover:text-zinc-500 sm:flex-none"
          >
            <Icon name="cancel" className="text-base" /> Cancel Auction
          </button>
        </div>
      </header>

      <section aria-label="Auction bidding summary" className="relative mb-8 overflow-hidden rounded-xl border border-[#F2CA50]/40 bg-[#1C1B1B] p-5 shadow-[0_0_36px_rgba(242,202,80,0.08)] sm:p-7 lg:p-9">
        <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.75fr)] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F2CA50]">
              <span className="size-1.5 rounded-full bg-[#F2CA50]" />
              {auction.status === 'ACTIVE' ? 'Current highest bid' : auction.status === 'ENDED' ? 'Final hammer price' : 'Starting price'}
            </p>
            <p className="mt-3 font-display text-4xl leading-none text-[#F2CA50] sm:text-5xl">
              {currentBid != null ? formatUsd(currentBid) : startingPrice}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-400">
              {currentBid != null && <span className="inline-flex items-center gap-1.5"><Icon name="payments" className="text-sm text-[#F2CA50]" /> Starting price {startingPrice}</span>}
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-white/10 rounded-lg border border-white/10 bg-black/20 px-4 py-4 sm:px-5">
            <div className="pr-4">
              <p className="text-[9px] font-semibold uppercase tracking-widest text-stone-500">{auction.status === 'ACTIVE' ? 'Time remaining' : 'Auction opens'}</p>
              <TimePanel auction={auction} />
              <p className="mt-2 text-[10px] text-stone-500">{auction.status === 'ACTIVE' ? 'Scheduled end' : 'Scheduled start'}: {formatOpenDate(auction.status === 'ACTIVE' ? auction.end_time : auction.start_time)}</p>
            </div>
            <div className="pl-4">
              <p className="text-[9px] font-semibold uppercase tracking-widest text-stone-500">Bid activity</p>
              <p className="mt-2 font-display text-2xl text-stone-100">{auction.bid_count}</p>
              <p className="text-[10px] text-stone-400">Recorded bids</p>
              <p className="mt-1 text-[10px] text-[#F2CA50]">{auction.bidder_count} unique bidders</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="min-w-0">
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-zinc-800 bg-[#1C1B1B]">
            {images.length > 0 ? (
              <button type="button" onClick={() => setZoomOpen(true)} aria-label="Open large image" className="absolute inset-0 block size-full cursor-zoom-in">
                <ProductImage src={images[selectedImage]} alt={auction.title} />
                <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded bg-black/70 px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-stone-200 backdrop-blur-sm">
                  <Icon name="zoom_in" className="text-sm text-[#F2CA50]" /> View image
                </span>
              </button>
            ) : (
              <div className="grid size-full place-items-center text-center text-stone-500">
                <div><Icon name="image" className="text-5xl" /><p className="mt-2 text-xs">No lot image available</p></div>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/70 px-4 py-3 text-[10px] uppercase tracking-wider text-stone-300 backdrop-blur-sm">
              <span>{auction.category} · {auction.lot_count} lots</span>
              <span>{images.length ? `${selectedImage + 1} / ${images.length} images` : 'Image unavailable'}</span>
            </div>
          </div>
          {images.length > 0 && (
            <div className={`mt-3 ${images.length > 5 ? 'grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2' : ''}`}>
              {images.length > 5 && (
                <button type="button" aria-label="Previous images" disabled={galleryStart === 0} onClick={() => moveGallery('previous')} className="grid size-9 place-items-center rounded-md border border-zinc-800 bg-[#1C1B1B] text-stone-300 transition hover:border-[#F2CA50] hover:text-[#F2CA50] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-zinc-800 disabled:hover:text-stone-300">
                  <Icon name="chevron_left" className="text-xl" />
                </button>
              )}
              <div className="grid min-w-0 grid-cols-5 gap-2">
                {visibleImages.map((image, index) => {
                  const imageIndex = galleryStart + index
                  return (
                    <button key={`${image}-${imageIndex}`} type="button" aria-label={`View image ${imageIndex + 1}`} aria-pressed={selectedImage === imageIndex} onClick={() => setSelectedImage(imageIndex)} className={`relative aspect-square overflow-hidden rounded-md border bg-[#1C1B1B] transition ${selectedImage === imageIndex ? 'border-[#F2CA50]' : 'border-zinc-800 opacity-70 hover:opacity-100'}`}>
                      <ProductImage src={image} alt={`${auction.title} view ${imageIndex + 1}`} />
                    </button>
                  )
                })}
              </div>
              {images.length > 5 && (
                <button type="button" aria-label="Next images" disabled={galleryStart + 5 >= images.length} onClick={() => moveGallery('next')} className="grid size-9 place-items-center rounded-md border border-zinc-800 bg-[#1C1B1B] text-stone-300 transition hover:border-[#F2CA50] hover:text-[#F2CA50] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-zinc-800 disabled:hover:text-stone-300">
                  <Icon name="chevron_right" className="text-xl" />
                </button>
              )}
            </div>
          )}
        </div>

        <section className="rounded-xl border border-zinc-800 bg-[#1C1B1B] p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">Consigned lot specification</p>
              <h2 className="mt-2 font-display text-2xl text-stone-100">Item Information</h2>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 pt-2 text-[9px] font-semibold uppercase tracking-wider text-[#F2CA50]"><Icon name="verified" className="text-sm" /> Seller record</span>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-5">
            <Spec label="Auction" value={auction.title} />
            <Spec label="Quantity" value={`${auction.lot_count} lots`} />
            <Spec label="Category" value={auction.category} />
            <Spec label="Brand" value={auction.brand || '—'} />
          </dl>
          <div className="mt-6 border-t border-white/10 pt-5">
            <h3 className="text-[9px] font-semibold uppercase tracking-widest text-stone-500">Description</h3>
            <p className="mt-3 text-sm leading-6 text-stone-400">Detailed item descriptions and provenance are not included in the current auction data.</p>
          </div>
          <div className="mt-5 border-t border-white/10 pt-5">
            <h3 className="text-[9px] font-semibold uppercase tracking-widest text-stone-500">Condition</h3>
            <p className="mt-3 text-sm leading-6 text-stone-400">Condition reports will appear here when provided for this consignment.</p>
          </div>
        </section>
      </section>

      <section className="mt-7 rounded-xl border border-zinc-800 bg-[#1C1B1B] p-5 sm:p-7">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">Saleroom governance &amp; escrow</p>
        <h2 className="mt-2 font-display text-2xl text-stone-100">Auction Information</h2>
        <div className="mt-5 border-t border-white/10 pt-5">
          <Spec label="Auction name" value={auction.title} />
        </div>
        <div className="mt-5 grid gap-5 border-t border-white/10 pt-5 sm:grid-cols-2 xl:grid-cols-4">
          <Spec label="Starting price" value={startingPrice} />
          <Spec label="Bid activity" value={`${auction.bid_count} bids · ${auction.bidder_count} bidders`} />
          <Spec label="Auction timeframe" value={`${formatOpenDate(auction.start_time)} – ${formatOpenDate(auction.end_time)}`} />
          <Spec label="Auction created" value={formatOpenDate(auction.created_at)} />
        </div>
      </section>

      <section className="mt-7 overflow-hidden rounded-xl border border-zinc-800 bg-[#1C1B1B]">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 p-5 sm:p-7">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">Verified bidding activity</p>
            <h2 className="mt-2 font-display text-2xl text-stone-100">Live Saleroom Ledger &amp; Bid Stream</h2>
          </div>
          <div className="flex gap-2 text-[9px] uppercase tracking-wide text-stone-400">
            <span className="rounded bg-black/30 px-2.5 py-2">Bids: {auction.bid_count}</span>
            <span className="rounded bg-black/30 px-2.5 py-2">Bidders: {auction.bidder_count}</span>
            {currentBid != null && <span className="rounded bg-black/30 px-2.5 py-2 text-[#F2CA50]">High bid: {formatUsd(currentBid)}</span>}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-black/20 text-[9px] uppercase tracking-widest text-stone-500">
              <tr><th className="px-5 py-4 font-medium">Sequence</th><th className="px-5 py-4 font-medium">Bidder</th><th className="px-5 py-4 font-medium">Bid amount</th><th className="px-5 py-4 font-medium">Timestamp</th><th className="px-5 py-4 font-medium">Audit status</th></tr>
            </thead>
            <tbody>
              {auction.bid_history?.length ? auction.bid_history.map((bid, index) => (
                <tr key={`${bid.sequence}-${bid.timestamp}`} className={`border-t border-white/5 ${index === 0 ? 'bg-[#F2CA50]/5' : 'transition-colors hover:bg-white/[0.02]'}`}>
                  <td className="whitespace-nowrap px-5 py-4 font-mono text-stone-500">#{String(bid.sequence).padStart(3, '0')}</td>
                  <td className="whitespace-nowrap px-5 py-4 font-medium text-stone-200">{bid.bidder_label}</td>
                  <td className={`whitespace-nowrap px-5 py-4 font-semibold tabular-nums ${index === 0 ? 'text-[#F2CA50]' : 'text-stone-300'}`}>{formatUsd(bid.amount)}</td>
                  <td className="whitespace-nowrap px-5 py-4 font-mono text-[10px] text-stone-500">{formatOpenDate(bid.timestamp)}</td>
                  <td className="whitespace-nowrap px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 text-[10px] ${index === 0 ? 'font-semibold text-[#F2CA50]' : 'text-stone-400'}`}>
                      <span className={`size-1.5 rounded-full ${index === 0 ? 'bg-[#F2CA50]' : 'bg-stone-600'}`} />
                      {bid.audit_status}
                    </span>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-stone-500">No recorded bids for this auction yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-7 flex flex-col gap-6 rounded-xl border border-zinc-800 bg-[#1C1B1B] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#F2CA50]/10 text-[#F2CA50]"><Icon name="shield" className="text-2xl" /></span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">Seller protection</p>
            <h2 className="mt-1 font-display text-xl text-stone-100">Auction security &amp; settlement</h2>
            <p className="mt-2 max-w-2xl text-xs leading-5 text-stone-400">Escrow and settlement terms are governed by the seller agreement associated with this auction.</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-6 border-t border-white/10 pt-4 text-center sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <div><p className="font-display text-xl text-[#F2CA50]">{auction.settlement_status ?? '—'}</p><p className="mt-1 text-[9px] uppercase tracking-widest text-stone-500">Settlement</p></div>
          <div><p className="font-display text-xl text-stone-300">{auction.bidder_count}</p><p className="mt-1 text-[9px] uppercase tracking-widest text-stone-500">Bidders</p></div>
        </div>
      </section>

      {zoomOpen && images[selectedImage] && (
        <div role="dialog" aria-modal="true" aria-label="Auction image viewer" tabIndex={-1} onClick={() => setZoomOpen(false)} className="fixed inset-0 z-50 grid place-items-center bg-black/95 p-4 sm:p-8">
          <button type="button" autoFocus aria-label="Close image viewer" onClick={() => setZoomOpen(false)} className="absolute right-4 top-4 grid size-11 place-items-center rounded-full border border-white/15 bg-[#1C1B1B] text-stone-200 transition hover:border-[#F2CA50] hover:text-[#F2CA50]">
            <Icon name="close" className="text-2xl" />
          </button>
          <img src={images[selectedImage]} alt={auction.title} onClick={(event) => event.stopPropagation()} className="max-h-full max-w-full cursor-zoom-out object-contain" />
          <span className="absolute bottom-5 rounded-full bg-[#1C1B1B] px-4 py-2 text-xs text-stone-300">{selectedImage + 1} / {images.length}</span>
        </div>
      )}
    </>
  )
}

function TimePanel({ auction }: { auction: SellerAuction }) {
  const isLive = auction.status === 'ACTIVE'
  const countdown = useCountdown(isLive ? auction.end_time : undefined)
  if (isLive && countdown) {
    return <p className="mt-2 font-mono text-xl tabular-nums text-stone-100">{pad2(countdown.h)}h {pad2(countdown.m)}m {pad2(countdown.s)}s</p>
  }
  if (auction.status === 'SCHEDULED' || auction.status === 'DRAFT') {
    return <p className="mt-2 font-display text-xl text-stone-100">{formatOpenDate(auction.start_time)}</p>
  }
  return <p className="mt-2 font-display text-xl text-stone-100">{auction.status === 'CANCELLED' ? 'Cancelled' : 'Completed'}</p>
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[9px] font-semibold uppercase tracking-widest text-stone-500">{label}</dt>
      <dd className="mt-1 break-words text-xs leading-5 text-stone-200">{value}</dd>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-hidden>
      <div className="h-24 rounded-xl bg-[#1C1B1B]" />
      <div className="h-40 rounded-xl bg-[#1C1B1B]" />
      <div className="grid gap-6 lg:grid-cols-2"><div className="aspect-[4/3] rounded-xl bg-[#1C1B1B]" /><div className="min-h-96 rounded-xl bg-[#1C1B1B]" /></div>
    </div>
  )
}
