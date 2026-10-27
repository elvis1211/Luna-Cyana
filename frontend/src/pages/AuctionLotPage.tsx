import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { DepositModal } from '../components/lot/DepositModal'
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

/** Tần suất làm mới giá khi phiên đang mở (chưa có WebSocket /ws/auctions/{id}) */
const POLL_MS = 10_000

const STATUS_BADGE: Record<AuctionStatus, string> = {
  ACTIVE: 'Live',
  SCHEDULED: 'Upcoming',
  ENDED: 'Ended',
  CANCELLED: 'Cancelled',
}

const EMPTY_LIVE: LotLiveData = { bids: null, next: null, deposit: null, autoBid: null }

export function AuctionLotPage() {
  const { auctionId = '' } = useParams()
  return <AuctionRoom key={auctionId} auctionId={auctionId} />
}

/**
 * Phòng đấu giá của một sản phẩm. Chưa đặt cọc (phiên còn mở) -> hiện popup đặt cọc trước;
 * hủy popup -> quay lại trang trước đó (Home / History...), mở thẳng link thì về danh sách đấu giá.
 */
function AuctionRoom({ auctionId }: { auctionId: string }) {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  // Ghi 1 lượt xem cho Trending Lots; lỗi thì bỏ qua
  useEffect(() => {
    void auctionService.recordView(auctionId).catch(() => undefined)
  }, [auctionId])

  const [auction, setAuction] = useState<AuctionDetail | null>(null)
  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [live, setLive] = useState<LotLiveData>(EMPTY_LIVE)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  /** Popup đặt cọc: chỉ bật khi tải trang lần đầu mà chưa cọc; tắt khi buyer bấm vào phòng hoặc rời đi */
  const [showDeposit, setShowDeposit] = useState(false)

  /** next-minimum trả 410 khi phiên chưa mở / đã đóng, auto-bid trả 404 khi chưa bật -> coi là null */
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
        setShowDeposit(
          (snap.auction.status === 'ACTIVE' || snap.auction.status === 'SCHEDULED') &&
            snap.live.deposit !== null &&
            !snap.live.deposit.is_registered,
        )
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

  // Có trang trước trong app -> quay lại đúng trang đó; mở thẳng link (key === 'default') -> về danh sách đấu giá
  const leaveRoom = useCallback(() => {
    if (location.key !== 'default') navigate(-1)
    else navigate('/buyer/auctions', { replace: true })
  }, [navigate, location.key])
  const onDeposited = useCallback(() => void refresh(), [refresh])

  const needsDeposit =
    !!auction &&
    (auction.status === 'ACTIVE' || auction.status === 'SCHEDULED') &&
    live.deposit !== null &&
    !live.deposit.is_registered

  return (
    <div className="nx-theme min-h-screen bg-(--nx-bg)">
      <Navbar />
      <main className="nx-font mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-8">
        {loading ? (
          <RoomSkeleton />
        ) : notFound ? (
          <section className="rounded-xl border border-white/10 bg-[#181818] p-8">
            <h1 className="font-display text-3xl text-white">Auction not found</h1>
            <p className="mt-2 text-sm text-(--nx-text-muted)">This auction does not exist or is no longer available.</p>
            <BackLink />
          </section>
        ) : error || !auction || !product ? (
          <Alert>Could not load this auction. {error}</Alert>
        ) : (
          <>
            <BackLink />
            <header className="mb-6 mt-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-[0.06em] ${isActive ? 'border-(--nx-primary)/70 text-(--nx-secondary)' : 'border-white/20 text-(--nx-text-muted)'}`}
              >
                <span className={`size-1.5 rounded-full ${isActive ? 'animate-pulse bg-(--nx-secondary)' : 'bg-(--nx-text-faint)'}`} />
                {STATUS_BADGE[auction.status]}
              </span>
              <h1 className="mt-3 font-display text-3xl leading-tight text-(--nx-text) sm:text-4xl">{product.productName}</h1>
            </header>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
              <div className="flex min-w-0 flex-col gap-6">
                <LotGallery images={product.images ?? []} title={product.productName} />
                <ProductInfo product={product} />
              </div>
              <LotBiddingPanel auction={auction} live={live} onChanged={refresh} />
            </div>

            {showDeposit && (
              <DepositModal
                lot={{
                  auction_id: auction.auction_id,
                  product_name: product.productName,
                  starting_price: auction.starting_price,
                  current_price: live.next?.current_price ?? auction.current_price,
                  status: auction.status,
                  end_time: auction.end_time,
                }}
                onClose={leaveRoom}
                onDeposited={onDeposited}
              />
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  )
}

/** Thông tin do seller cung cấp */
function ProductInfo({ product }: { product: ProductDetail }) {
  const specs = [
    { label: 'Category', value: product.categoryName },
    ...(product.brand ? [{ label: 'Brand', value: product.brand }] : []),
    ...(product.attributes ?? []),
  ]
  const paragraphs = product.description.split(/\n{2,}/).filter(Boolean)

  return (
    <section className="rounded-xl border border-white/10 bg-[#181818] p-5">
      <h2 className="font-display text-xl text-(--nx-text)">Item details</h2>
      <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {specs.map((s) => (
          <div key={s.label}>
            <dt className="text-xs uppercase tracking-[0.04em] text-(--nx-text-subtle)">{s.label}</dt>
            <dd className="mt-0.5 text-sm text-(--nx-text)">{s.value}</dd>
          </div>
        ))}
      </dl>
      {paragraphs.length > 0 && (
        <div className="mt-5 flex flex-col gap-3 text-[15px] leading-6 text-(--nx-text)">
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
      {product.conditionNote && (
        <>
          <h3 className="mt-5 text-xs uppercase tracking-[0.04em] text-(--nx-text-subtle)">Condition</h3>
          <p className="mt-1 text-[15px] leading-6 text-(--nx-text)">{product.conditionNote}</p>
        </>
      )}
    </section>
  )
}

function BackLink() {
  return (
    <Link to="/buyer/auctions" className="inline-flex items-center gap-1 text-sm text-(--nx-text-subtle) transition hover:text-(--nx-secondary)">
      <Icon name="arrow_back" className="text-base!" /> Auctions
    </Link>
  )
}

function RoomSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden>
      <div className="h-4 w-24 rounded bg-white/5" />
      <div className="mt-4 h-10 w-2/3 rounded bg-white/5" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
        <div className="aspect-[4/3] rounded-xl bg-white/5" />
        <div className="h-[420px] rounded-xl bg-white/5" />
      </div>
    </div>
  )
}
