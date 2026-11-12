import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { ProductImage } from '../components/common/ProductImage'
import { useCountdown } from '../hooks/useCountdown'
import { useNow } from '../hooks/useNow'
import { auctionService } from '../services/auctionService'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { MOCK_WATCH_GALLERY_IMAGES } from '../services/mock-api/mockAssets'
import { getErrorMessage } from '../services/apiError'
import { formatOpenDate } from '../utils/auctionTime'
import { formatUsd, pad2 } from '../utils/format'
import type { SellerAuction } from '../types/sellerAuction'

const STATUS_LABEL: Record<SellerAuction['status'], string> = {
  ACTIVE: 'Đang đấu giá',
  SCHEDULED: 'Sắp mở',
  DRAFT: 'Bản nháp',
  PENDING_REVIEW: 'Chờ nhân viên duyệt',
  REJECTED: 'Bị từ chối',
  ENDED: 'Đã kết thúc',
  CANCELLED: 'Đã huỷ',
}

export function SellerAuctionDetailPage() {
  const { auctionId = '' } = useParams()
  return <SellerAuctionDetail key={auctionId} auctionId={auctionId} />
}

function SellerAuctionDetail({ auctionId }: { auctionId: string }) {
  const [auction, setAuction] = useState<SellerAuction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([
      sellerAuctionService.getAuctionDetail(auctionId),
      auctionService.detail(auctionId).catch(() => null),
    ])
      .then(([detail, auctionDetail]) => {
        if (!active) return
        setAuction(detail && auctionDetail
          ? { ...detail, starting_price: auctionDetail.starting_price ?? detail.starting_price }
          : detail ?? null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [auctionId])

  return (
 <div className="min-h-screen text-stone-200">
      <Navbar />
      <main className="mx-auto min-h-[65vh] w-full max-w-[1280px] px-4 py-7 sm:px-8 lg:px-16">
        <nav aria-label="Đường dẫn" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <Link to="/seller/auctions" className="transition hover:text-[#74dce5]">Phiên đấu giá của tôi</Link>
          <Icon name="chevron_right" className="text-sm" />
          <span className="text-[#74dce5]">Chi tiết phiên</span>
          <span className="rounded-sm bg-[#0a2537] px-2 py-1 font-mono text-xs text-stone-400">{auctionId}</span>
        </nav>

        {loading ? (
          <DetailSkeleton />
        ) : error ? (
          <Alert>Could not load this auction. {error}</Alert>
        ) : !auction ? (
          <section className="rounded-xl border border-zinc-800 bg-[#0a2537] p-8">
            <h1 className="font-display text-3xl text-stone-100">Không tìm thấy phiên</h1>
            <p className="mt-2 text-sm text-stone-400">Auction {auctionId} is unavailable or you do not have access to it.</p>
            <Link to="/seller/auctions" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#74dce5] hover:text-amber-200">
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
  const now = useNow()
  const [selectedImage, setSelectedImage] = useState(0)
  const [galleryStart, setGalleryStart] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const auctionImages = auction.image_urls?.length ? auction.image_urls : auction.image_url ? [auction.image_url] : []
  const images = import.meta.env.DEV && auctionImages.length < 2
    ? MOCK_WATCH_GALLERY_IMAGES
    : auctionImages
  const visibleImages = images.slice(galleryStart, galleryStart + 5)
  const canManage = auction.status === 'DRAFT' || auction.status === 'PENDING_REVIEW' || auction.status === 'REJECTED' || (auction.status === 'SCHEDULED' && Date.parse(auction.start_time) > now)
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
      {auction.status === 'REJECTED' && auction.reject_reason && (
        <div className="mb-6">
          <Alert>Rejected by staff: {auction.reject_reason}. Edit the auction and submit it for review again.</Alert>
        </div>
      )}
      {auction.status === 'PENDING_REVIEW' && (
        <div className="mb-6">
          <Alert kind="success">Phiên đang chờ duyệt; người mua chỉ thấy sau khi được duyệt.</Alert>
        </div>
      )}
      <header className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div className="max-w-4xl">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-[#74dce5]/10 px-2 py-1 text-[#74dce5]">
              <span className={`size-1.5 rounded-full ${auction.status === 'ACTIVE' ? 'bg-[#74dce5]' : 'bg-stone-500'}`} />
              {STATUS_LABEL[auction.status]}
            </span>
            <span className="text-stone-600">•</span>
            <span className="text-stone-400">Auction ID: {auction.auction_id}</span>
            <span className="text-stone-600">•</span>
            <span className="text-stone-400">{auction.lot_count} lots</span>
          </div>
          <h1 className="nx-title text-3xl leading-tight text-stone-100 sm:text-4xl lg:text-5xl">{auction.product_name}</h1>
          <p className="mt-3 text-sm text-stone-400">{auction.category} <span className="px-1.5 text-stone-600">•</span> {auction.location} <span className="px-1.5 text-stone-600">•</span> {auction.format.replaceAll('_', ' ')}</p>
        </div>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          {canManage ? (
            <Link to="/seller/consignments" title="Cấu hình phiên do bộ phận đấu giá thực hiện" className="nx-gold inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-[#74dce5]/50 bg-[#74dce5] px-4 text-xs font-semibold uppercase tracking-wider text-neutral-950 transition-colors hover:bg-amber-200 sm:flex-none">
              <Icon name="tune" className="text-base" /> Yêu cầu ký gửi
            </Link>
          ) : (
            <button type="button" disabled title="Không thể đổi cấu hình sau khi phiên bắt đầu" className="inline-flex min-h-11 flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-md border border-zinc-700 bg-zinc-800 px-4 text-xs font-semibold uppercase tracking-wider text-zinc-500 sm:flex-none">
              <Icon name="tune" className="text-base" /> Cấu hình phiên
            </button>
          )}
          <button
            type="button"
            disabled={!canManage}
            title={canManage ? 'Huỷ phiên này' : 'Không thể huỷ sau khi phiên bắt đầu'}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md border border-[#74dce5]/50 bg-transparent px-4 text-xs font-semibold uppercase tracking-wider text-[#74dce5] transition-colors hover:bg-[#74dce5] hover:text-neutral-950 disabled:cursor-not-allowed disabled:border-zinc-700 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:hover:bg-zinc-800 disabled:hover:text-zinc-500 sm:flex-none"
          >
            <Icon name="cancel" className="text-base" /> Cancel Auction
          </button>
        </div>
      </header>

      <section aria-label="Tóm tắt đặt giá" className="relative mb-8 overflow-hidden rounded-xl border border-[#74dce5]/40 bg-[#0a2537] p-5 shadow-[0_0_36px_rgba(116,220,229,0.08)] sm:p-7 lg:p-9">
        <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.75fr)] lg:items-center">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#74dce5]">
              <span className="size-1.5 rounded-full bg-[#74dce5]" />
              {auction.status === 'ACTIVE' ? 'Giá cao nhất hiện tại' : auction.status === 'ENDED' ? 'Giá chốt' : 'Giá khởi điểm'}
            </p>
            <p className="mt-3 font-display text-4xl leading-none text-[#74dce5] sm:text-5xl">
              {currentBid != null ? formatUsd(currentBid) : startingPrice}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-400">
              {currentBid != null && <span className="inline-flex items-center gap-1.5"><Icon name="payments" className="text-sm text-[#74dce5]" /> Starting price {startingPrice}</span>}
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-white/10 rounded-lg border border-white/10 bg-black/20 px-4 py-4 sm:px-5">
            <div className="pr-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">{auction.status === 'ACTIVE' ? 'Thời gian còn lại' : 'Mở phiên'}</p>
              <TimePanel auction={auction} />
              <p className="mt-2 text-xs text-stone-500">{auction.status === 'ACTIVE' ? 'Dự kiến kết thúc' : 'Dự kiến mở'}: {formatOpenDate(auction.status === 'ACTIVE' ? auction.end_time : auction.start_time)}</p>
            </div>
            <div className="pl-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-stone-500">Hoạt động đặt giá</p>
              <p className="mt-2 font-display text-2xl text-stone-100">{auction.bid_count}</p>
              <p className="text-xs text-stone-400">Lượt đặt giá</p>
              <p className="mt-1 text-xs text-[#74dce5]">{auction.bidder_count} unique bidders</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="min-w-0">
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-zinc-800 bg-[#0a2537]">
            {images.length > 0 ? (
              <button type="button" onClick={() => setZoomOpen(true)} aria-label="Xem ảnh lớn" className="absolute inset-0 block size-full cursor-zoom-in">
                <ProductImage src={images[selectedImage]} alt={auction.product_name} />
                <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded bg-black/70 px-2.5 py-2 text-xs font-semibold uppercase tracking-wider text-stone-200 backdrop-blur-sm">
                  <Icon name="zoom_in" className="text-sm text-[#74dce5]" /> View image
                </span>
              </button>
            ) : (
              <div className="grid size-full place-items-center text-center text-stone-500">
                <div><Icon name="image" className="text-5xl" /><p className="mt-2 text-xs">Chưa có ảnh</p></div>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/70 px-4 py-3 text-xs uppercase tracking-wider text-stone-300 backdrop-blur-sm">
              <span>{auction.category} · {auction.lot_count} lots</span>
              <span>{images.length ? `${selectedImage + 1} / ${images.length} images` : 'Không tải được ảnh'}</span>
            </div>
          </div>
          {images.length > 0 && (
            <div className={`mt-3 ${images.length > 5 ? 'grid grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-2' : ''}`}>
              {images.length > 5 && (
                <button type="button" aria-label="Ảnh trước" disabled={galleryStart === 0} onClick={() => moveGallery('previous')} className="grid size-9 place-items-center rounded-md border border-zinc-800 bg-[#0a2537] text-stone-300 transition hover:border-[#74dce5] hover:text-[#74dce5] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-zinc-800 disabled:hover:text-stone-300">
                  <Icon name="chevron_left" className="text-xl" />
                </button>
              )}
              <div className="grid min-w-0 grid-cols-5 gap-2">
                {visibleImages.map((image, index) => {
                  const imageIndex = galleryStart + index
                  return (
                    <button key={`${image}-${imageIndex}`} type="button" aria-label={`Xem ảnh ${imageIndex + 1}`} aria-pressed={selectedImage === imageIndex} onClick={() => setSelectedImage(imageIndex)} className={`relative aspect-square overflow-hidden rounded-md border bg-[#0a2537] transition ${selectedImage === imageIndex ? 'border-[#74dce5]' : 'border-zinc-800 opacity-70 hover:opacity-100'}`}>
                      <ProductImage src={image} alt={`${auction.product_name} view ${imageIndex + 1}`} />
                    </button>
                  )
                })}
              </div>
              {images.length > 5 && (
                <button type="button" aria-label="Ảnh sau" disabled={galleryStart + 5 >= images.length} onClick={() => moveGallery('next')} className="grid size-9 place-items-center rounded-md border border-zinc-800 bg-[#0a2537] text-stone-300 transition hover:border-[#74dce5] hover:text-[#74dce5] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-zinc-800 disabled:hover:text-stone-300">
                  <Icon name="chevron_right" className="text-xl" />
                </button>
              )}
            </div>
          )}
        </div>

        <section className="rounded-xl border border-zinc-800 bg-[#0a2537] p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#74dce5]">Thông tin vật phẩm ký gửi</p>
              <h2 className="mt-2 font-display text-2xl text-stone-100">Thông tin sản phẩm</h2>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 pt-2 text-xs font-semibold uppercase tracking-wider text-[#74dce5]"><Icon name="verified" className="text-sm" /> Hồ sơ người bán</span>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-5">
            <Spec label="Sản phẩm" value={auction.product_name} />
            <Spec label="Số lượng" value={`${auction.lot_count} lots`} />
            <Spec label="Danh mục" value={auction.category} />
            <Spec label="Thương hiệu" value={auction.brand || '—'} />
          </dl>
          <div className="mt-6 border-t border-white/10 pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-stone-500">Mô tả</h3>
            <p className="mt-3 text-sm leading-6 text-stone-400">Dữ liệu phiên hiện chưa kèm mô tả chi tiết.</p>
          </div>
          <div className="mt-5 border-t border-white/10 pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-widest text-stone-500">Tình trạng</h3>
            <p className="mt-3 text-sm leading-6 text-stone-400">Thông tin tình trạng sẽ hiện ở đây khi có.</p>
          </div>
        </section>
      </section>

      <section className="mt-7 rounded-xl border border-zinc-800 bg-[#0a2537] p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#74dce5]">Cấu hình phiên</p>
        <h2 className="mt-2 font-display text-2xl text-stone-100">Thông tin phiên</h2>
        <div className="mt-5 border-t border-white/10 pt-5">
          <Spec label="Tên sản phẩm" value={auction.product_name} />
        </div>
        <div className="mt-5 grid gap-5 border-t border-white/10 pt-5 sm:grid-cols-2 xl:grid-cols-4">
          <Spec label="Giá khởi điểm" value={startingPrice} />
          <Spec label="Hoạt động đặt giá" value={`${auction.bid_count} bids · ${auction.bidder_count} bidders`} />
          <Spec label="Thời gian phiên" value={`${formatOpenDate(auction.start_time)} – ${formatOpenDate(auction.end_time)}`} />
          <Spec label="Ngày tạo phiên" value={formatOpenDate(auction.created_at)} />
        </div>
      </section>

      <section className="mt-7 overflow-hidden rounded-xl border border-zinc-800 bg-[#0a2537]">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 p-5 sm:p-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#74dce5]">Lịch sử đặt giá</p>
            <h2 className="mt-2 font-display text-2xl text-stone-100">Các lượt đặt giá</h2>
          </div>
          <div className="flex gap-2 text-xs uppercase tracking-wide text-stone-400">
            <span className="rounded bg-black/30 px-2.5 py-2">Bids: {auction.bid_count}</span>
            <span className="rounded bg-black/30 px-2.5 py-2">Bidders: {auction.bidder_count}</span>
            {currentBid != null && <span className="rounded bg-black/30 px-2.5 py-2 text-[#74dce5]">High bid: {formatUsd(currentBid)}</span>}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-black/20 text-xs uppercase tracking-widest text-stone-500">
              <tr><th className="px-5 py-4 font-medium">STT</th><th className="px-5 py-4 font-medium">Người đặt</th><th className="px-5 py-4 font-medium">Giá đặt</th><th className="px-5 py-4 font-medium">Thời điểm</th><th className="px-5 py-4 font-medium">Trạng thái</th></tr>
            </thead>
            <tbody>
              {auction.bid_history?.length ? auction.bid_history.map((bid, index) => (
                <tr key={`${bid.sequence}-${bid.timestamp}`} className={`border-t border-white/5 ${index === 0 ? 'bg-[#74dce5]/5' : 'transition-colors hover:bg-white/[0.02]'}`}>
                  <td className="whitespace-nowrap px-5 py-4 font-mono text-stone-500">#{String(bid.sequence).padStart(3, '0')}</td>
                  <td className="whitespace-nowrap px-5 py-4 font-medium text-stone-200">{bid.bidder_label}</td>
                  <td className={`whitespace-nowrap px-5 py-4 font-semibold tabular-nums ${index === 0 ? 'text-[#74dce5]' : 'text-stone-300'}`}>{formatUsd(bid.amount)}</td>
                  <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-stone-500">{formatOpenDate(bid.timestamp)}</td>
                  <td className="whitespace-nowrap px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 text-xs ${index === 0 ? 'font-semibold text-[#74dce5]' : 'text-stone-400'}`}>
                      <span className={`size-1.5 rounded-full ${index === 0 ? 'bg-[#74dce5]' : 'bg-stone-600'}`} />
                      {bid.audit_status}
                    </span>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-sm text-stone-500">Phiên chưa có lượt đặt giá nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {zoomOpen && images[selectedImage] && (
        <div role="dialog" aria-modal="true" aria-label="Xem ảnh" tabIndex={-1} onClick={() => setZoomOpen(false)} className="fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/95 p-4 sm:p-8">
          <button type="button" autoFocus aria-label="Đóng" onClick={() => setZoomOpen(false)} className="absolute right-4 top-4 grid size-11 place-items-center rounded-full border border-white/15 bg-[#0a2537] text-stone-200 transition hover:border-[#74dce5] hover:text-[#74dce5]">
            <Icon name="close" className="text-2xl" />
          </button>
          <img src={images[selectedImage]} alt={auction.product_name} onClick={(event) => event.stopPropagation()} className="max-h-full max-w-full cursor-zoom-out object-contain" />
          <span className="absolute bottom-5 rounded-full bg-[#0a2537] px-4 py-2 text-xs text-stone-300">{selectedImage + 1} / {images.length}</span>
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
  if (auction.status === 'SCHEDULED' || auction.status === 'DRAFT' || auction.status === 'PENDING_REVIEW' || auction.status === 'REJECTED') {
    return <p className="mt-2 font-display text-xl text-stone-100">{formatOpenDate(auction.start_time)}</p>
  }
  return <p className="mt-2 font-display text-xl text-stone-100">{auction.status === 'CANCELLED' ? 'Cancelled' : 'Completed'}</p>
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-widest text-stone-500">{label}</dt>
      <dd className="mt-1 break-words text-xs leading-5 text-stone-200">{value}</dd>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="animate-pulse space-y-6" aria-hidden>
      <div className="h-24 rounded-xl bg-[#0a2537]" />
      <div className="h-40 rounded-xl bg-[#0a2537]" />
      <div className="grid gap-6 lg:grid-cols-2"><div className="aspect-[4/3] rounded-xl bg-[#0a2537]" /><div className="min-h-96 rounded-xl bg-[#0a2537]" /></div>
    </div>
  )
}
