import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { LotBiddingPanel, type LotLiveData } from '../components/lot/LotBiddingPanel'
import { LotGallery } from '../components/lot/LotGallery'
import { ApiError, getErrorMessage } from '../services/apiError'
import { auctionService } from '../services/auctionService'
import { autoBidService } from '../services/autoBidService'
import { bidService } from '../services/bidService'
import { depositService } from '../services/depositService'
import { productService } from '../services/productService'
import type { AuctionDetail, AuctionStatus } from '../types/auction'
import type { ProductDetail } from '../types/product'
import { formatUsd2 as usd2 } from '../utils/format'

/** Tần suất làm mới giá / bid log khi lot đang mở (chưa có WebSocket /ws/auctions/{id}) */
const POLL_MS = 10_000
const SALEROOM_TZ = 'Europe/Zurich'

const STATUS_BADGE: Record<AuctionStatus, string> = {
  ACTIVE: 'Live auction',
  SCHEDULED: 'Upcoming',
  ENDED: 'Closed',
  CANCELLED: 'Withdrawn',
}

const SALEROOM_STATUS: Record<AuctionStatus, string> = {
  ACTIVE: 'Open • FINMA Escrow',
  SCHEDULED: 'Upcoming • Pre-registration',
  ENDED: 'Closed • Settlement',
  CANCELLED: 'Withdrawn',
}

/** "Oct 24, 2026 • 10:00 CEST" — giờ phòng đấu giá Geneva */
function formatSaleroomDate(iso: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-US', { timeZone: SALEROOM_TZ, month: 'short', day: 'numeric', year: 'numeric' })
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SALEROOM_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).formatToParts(d)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return `${date} • ${part('hour')}:${part('minute')} ${part('timeZoneName')}`
}

const EMPTY_LIVE: LotLiveData = { bids: null, next: null, deposit: null, autoBid: null }

export function AuctionLotPage() {
  const { auctionId = '' } = useParams()
  return <AuctionLot key={auctionId} auctionId={auctionId} />
}

function AuctionLot({ auctionId }: { auctionId: string }) {
  // Mở lot luôn bắt đầu từ đầu trang (router không tự cuộn về đầu khi chuyển trang)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  // Ghi 1 lượt xem cho Trending Lots (BE tự bỏ qua nếu cùng user mở lại trong 30 phút); lỗi thì bỏ qua
  useEffect(() => {
    void auctionService.recordView(auctionId).catch(() => undefined)
  }, [auctionId])

  const [auction, setAuction] = useState<AuctionDetail | null>(null)
  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [live, setLive] = useState<LotLiveData>(EMPTY_LIVE)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)

  /**
   * Dữ liệu thay đổi theo thời gian: GET auction_detail, bid log, next-minimum, deposit, auto-bid.
   * next-minimum trả 410 khi lot chưa mở / đã đóng, auto-bid trả 404 khi chưa bật -> coi là null.
   */
  const fetchLive = useCallback(async () => {
    const [a, bids, next, deposit, autoBid] = await Promise.all([
      auctionService.detail(auctionId),
      bidService.history(auctionId, { page: 1, size: 10 }).catch(() => null),
      bidService.nextMinimum(auctionId).catch(() => null),
      depositService.requirement(auctionId).catch(() => null),
      autoBidService.get(auctionId).catch(() => null),
    ])
    return { auction: a, live: { bids, next, deposit, autoBid } }
  }, [auctionId])

  const refresh = useCallback(
    () =>
      fetchLive()
        .then((snap) => {
          setAuction(snap.auction)
          setLive(snap.live)
        })
        .catch(() => undefined), // lỗi khi làm mới -> giữ dữ liệu cũ, lần sau thử lại
    [fetchLive],
  )

  useEffect(() => {
    let alive = true
    fetchLive()
      .then(async (snap) => {
        const p = await productService.detail(snap.auction.product_id)
        if (!alive) return
        setAuction(snap.auction)
        setLive(snap.live)
        setProduct(p)
      })
      .catch((err: unknown) => {
        if (!alive) return
        if (err instanceof ApiError && err.status === 404) setNotFound(true)
        else setError(getErrorMessage(err))
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [fetchLive])

  const isActive = auction?.status === 'ACTIVE'
  useEffect(() => {
    if (!isActive) return
    const id = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(id)
  }, [isActive, refresh])

  return (
    <div className="nx-theme min-h-screen bg-(--nx-bg)">
      <Navbar />
      <main className="nx-font mx-auto w-full max-w-[1284px] px-4 py-8 sm:px-8 lg:px-12">
        {loading ? (
          <LotSkeleton />
        ) : notFound ? (
          <section className="rounded-[3px] border border-white/10 bg-[#181818] p-8">
            <h1 className="font-display text-3xl text-white">Lot not found</h1>
            <p className="mt-2 text-sm text-(--nx-text-muted)">Auction {auctionId} does not exist or is no longer available.</p>
            <Link to="/buyer/auctions" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-(--nx-secondary) hover:text-white">
              <Icon name="arrow_back" className="text-base!" /> Back to auctions
            </Link>
          </section>
        ) : error || !auction || !product ? (
          <Alert>Could not load this lot. {error}</Alert>
        ) : (
          <LotContent auction={auction} product={product} live={live} onChanged={refresh} />
        )}
      </main>
      <Footer />
    </div>
  )
}

function LotContent({
  auction,
  product,
  live,
  onChanged,
}: {
  auction: AuctionDetail
  product: ProductDetail
  live: LotLiveData
  onChanged: () => Promise<void>
}) {
  const lotNo = auction.lot_number ?? '—'
  const plates = product.images ?? []
  const paragraphs = product.description.split(/\n{2,}/).filter(Boolean)
  const isActive = auction.status === 'ACTIVE'
  const lot = {
    auction_id: auction.auction_id,
    product_id: product.productId,
    product_name: product.productName,
    image_url: plates[0]?.url ?? null,
    lot_number: auction.lot_number ?? '',
    category_name: product.categoryName,
    starting_price: auction.starting_price,
  }

  return (
    <>
      {/* ── Breadcrumb ── */}
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] uppercase tracking-[0.1em] text-(--nx-text-subtle)">
        <Link to="/buyer/auctions" className="flex items-center gap-1 transition hover:text-(--nx-secondary)">
          <Icon name="arrow_back" className="text-[15px]!" /> Auctions
        </Link>
        {auction.auction_name && (
          <>
            <span>/</span>
            <span className="truncate">{auction.auction_name}</span>
          </>
        )}
        <span>/</span>
        <span className="font-medium text-white">Lot #{lotNo}</span>
      </nav>

      {/* ── Tiêu đề ── */}
      <header className="mb-3 border-b border-white/10 pb-4">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px] font-medium uppercase tracking-[0.04em]">
          <span className={`flex h-6 items-center gap-1.5 rounded-[2px] border px-2.5 ${isActive ? 'border-(--nx-primary)/80 bg-(--nx-primary)/5 text-(--nx-secondary)' : 'border-white/20 text-(--nx-text-muted)'}`}>
            <span className={`size-2 rounded-full ${isActive ? 'bg-(--nx-secondary)' : 'bg-(--nx-text-faint)'}`} />
            {STATUS_BADGE[auction.status]}
          </span>
          <span className="flex h-6 items-center rounded-[2px] bg-white/8 px-2.5 font-normal text-(--nx-text-muted)">Saleroom session lot #{lotNo}</span>
          {auction.vault_location && (
            <span className="flex h-6 items-center rounded-[2px] bg-(--nx-primary)/15 px-2.5 text-(--nx-secondary)">{auction.vault_location}</span>
          )}
          {!!auction.extended_minutes && (
            <span className="flex h-6 items-center rounded-[2px] bg-(--nx-secondary) px-2.5 text-(--nx-on-primary)">Extended +{auction.extended_minutes}m</span>
          )}
        </div>
        <h1 className="max-w-[860px] font-display text-[32px] leading-[1.15] text-(--nx-text) sm:text-[38px] lg:text-[44px] lg:leading-[50px]">
          {product.productName}
        </h1>
        <p className="mt-1 text-[13px] text-(--nx-text-subtle)">
          Lot #{lotNo} <Dot /> Auction Identifier: <span className="text-(--nx-text-muted)">{auction.auction_id}</span>
          {product.attributes?.map((a) => (
            <span key={a.label}>
              <Dot /> {a.label}: {a.value}
            </span>
          ))}
        </p>
      </header>

      <div className="grid gap-6 pt-2 lg:grid-cols-[minmax(0,1fr)_368px] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4">
          <LotGallery plates={plates} title={product.productName} />

          {/* ── Curatorial Lot Specification ── */}
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <h2 className="flex items-center gap-2.5 font-display text-[25px] leading-8 text-(--nx-text)">
                <Icon name="verified" className="text-[22px]! text-(--nx-secondary)" /> Curatorial Lot Specification
              </h2>
              <span className="flex h-[22px] items-center gap-1 rounded-[2px] bg-(--nx-primary)/15 px-2 text-xs font-semibold uppercase tracking-[0.02em] text-(--nx-secondary)">
                <Icon name="check_circle" className="text-sm!" /> Intake verified
              </span>
            </div>

            <dl className="mt-6 grid gap-4 sm:grid-cols-3">
              <SpecCard label="Lot category" value={product.categoryName} />
              <SpecCard label="Brand / Maison" value={product.brand ?? '—'} />
              <SpecCard label="Lot quantity" value={product.quantityLabel ?? '1 Lot'} />
            </dl>

            <h3 className={`mt-7 ${SECTION_LABEL}`}>Curatorial lot description</h3>
            <div className="mt-2 flex flex-col gap-4 rounded-[2px] border border-white/10 bg-[#161616] p-3 text-[15.5px] leading-6 text-(--nx-text)">
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>

            {product.conditionNote && (
              <>
                <div className="mt-6 flex items-center justify-between gap-3">
                  <h3 className={SECTION_LABEL}>Condition</h3>
                  <span className="flex h-7 items-center rounded-[2px] border border-white/10 px-2.5 text-xs uppercase tracking-[0.02em] text-(--nx-text-subtle)">
                    Seller provided
                  </span>
                </div>
                <div className="mt-4 rounded-[2px] border border-white/10 bg-[#161616] p-4">
                  <p className="text-[15.5px] leading-6 text-(--nx-text)">{product.conditionNote}</p>
                  <p className="mt-4 text-xs italic leading-[22px] text-(--nx-text-faint)">
                    Note: This condition assessment is provided directly by the consignor/seller and has not undergone third-party laboratory certification, grading, or formal score evaluation.
                  </p>
                </div>
              </>
            )}
          </Panel>

          {/* ── Saleroom Auction Parameters ── */}
          <Panel>
            <h2 className="border-b border-white/10 pb-3 font-display text-[25px] leading-8 text-(--nx-text)">Saleroom Auction Parameters</h2>
            <dl className="mt-6 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              <Param label="Auction name" value={auction.auction_name ?? auction.auction_id} />
              <Param
                label="Saleroom status"
                value={
                  <span className={`flex items-center gap-1.5 ${isActive ? 'text-(--nx-secondary)' : ''}`}>
                    <span className={`size-1.5 rounded-full ${isActive ? 'bg-(--nx-secondary)' : 'bg-(--nx-text-faint)'}`} />
                    {SALEROOM_STATUS[auction.status]}
                  </span>
                }
              />
              <Param label="Starting reserve" value={`${usd2(auction.starting_price)} USD`} />
              <Param label="Bid increment" value={<span className="text-(--nx-secondary)">{usd2(live.next?.bid_increment ?? auction.bid_increment)} USD</span>} />
              <Param label="Saleroom start" value={formatSaleroomDate(auction.start_time)} />
              <Param
                label={auction.status === 'ENDED' ? 'Closed at' : 'Estimated closing'}
                value={`${formatSaleroomDate(auction.end_time)}${isActive ? ' (+5m soft close)' : ''}`}
              />
            </dl>
          </Panel>
        </div>

        <LotBiddingPanel auction={auction} live={live} lot={lot} onChanged={onChanged} />
      </div>
    </>
  )
}

const SECTION_LABEL = 'text-[13px] font-medium uppercase tracking-[0.02em] text-(--nx-text-muted)'

const Dot = () => <span className="px-1 text-(--nx-text-faint)">•</span>

function Panel({ children }: { children: ReactNode }) {
  return <section className="rounded-[3px] border border-white/10 bg-[#181818] p-4 sm:px-[17px] sm:py-5">{children}</section>
}

function SpecCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[2px] border border-white/10 bg-[#1b1b1b] px-2.5 py-3">
      <dt className="text-[11.5px] uppercase tracking-[0.02em] text-(--nx-text-subtle)">{label}</dt>
      <dd className="mt-1.5 text-[15px] leading-[22px] text-(--nx-text)">{value}</dd>
    </div>
  )
}

function Param({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-[11.5px] uppercase tracking-[0.02em] text-(--nx-text-subtle)">{label}</dt>
      <dd className="mt-2 text-[15px] text-(--nx-text)">{value}</dd>
    </div>
  )
}

function LotSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden>
      <div className="h-4 w-80 rounded bg-white/5" />
      <div className="mt-4 h-12 w-3/4 rounded bg-white/5" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_368px] lg:gap-10">
        <div className="aspect-[13/8] rounded-[3px] bg-white/5" />
        <div className="h-[1000px] rounded-md bg-white/5" />
      </div>
    </div>
  )
}
