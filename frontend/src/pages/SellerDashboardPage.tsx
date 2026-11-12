import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { Icon } from '../components/common/Icon'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { sellerProductService } from '../services/sellerProductService'
import type { SellerAuction, SellerAuctionSummary } from '../types/sellerAuction'

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

async function loadAllEndedAuctions(): Promise<SellerAuction[]> {
  const firstPage = await sellerAuctionService.myAuctions({ tab: 'ENDED', page: 1, size: 100 })
  if (firstPage.pagination.total_pages <= 1) return firstPage.data

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.pagination.total_pages - 1 }, (_, index) =>
      sellerAuctionService.myAuctions({ tab: 'ENDED', page: index + 2, size: 100 }),
    ),
  )
  return [...firstPage.data, ...remainingPages.flatMap((page) => page.data)]
}

async function loadAllUpcomingAuctions(): Promise<SellerAuction[]> {
  const firstPage = await sellerAuctionService.myAuctions({ tab: 'UPCOMING', page: 1, size: 100 })
  if (firstPage.pagination.total_pages <= 1) return firstPage.data

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.pagination.total_pages - 1 }, (_, index) =>
      sellerAuctionService.myAuctions({ tab: 'UPCOMING', page: index + 2, size: 100 }),
    ),
  )
  return [...firstPage.data, ...remainingPages.flatMap((page) => page.data)]
}

// ── Countdown timer hook ─────────────────────────────────────────────────────
function useCountdown(targetSeconds: number) {
  const [left, setLeft] = useState(targetSeconds)
  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(id)
  }, [])
  const h = String(Math.floor(left / 3600)).padStart(2, '0')
  const m = String(Math.floor((left % 3600) / 60)).padStart(2, '0')
  const s = String(left % 60).padStart(2, '0')
  return `${h}h : ${m}m : ${s}s`
}

// ── Stat card ────────────────────────────────────────────────────────────────
function StatCard({
  label,
  value,
  sub,
  barWidth,
  accent = false,
}: {
  label: string
  value: string
  sub?: string
  barWidth: string
  accent?: boolean
}) {
  return (
    <div className="flex h-full min-h-40 flex-col gap-1 rounded-xs bg-[#0a2537] px-6 pt-6 pb-6 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#a7b9c4]">{label}</span>
        <span className={`size-3.5 rounded-sm ${accent ? 'bg-[#74dce5]' : 'bg-[#74dce5]'}`} />
      </div>
      <div className={`text-3xl font-medium leading-9 font-display ${accent ? 'text-[#74dce5]' : 'text-[#e9f1f5]'}`}>
        {value}
        {accent && <span className="ml-1 text-xs font-normal leading-5 tracking-tight text-[#a7b9c4]">VND</span>}
      </div>
      {sub && (
        <div className="flex items-center gap-1.5 pt-1 pb-1">
          {sub.split('•').map((part, i) => (
            <span
              key={i}
              className={`text-xs leading-4 ${
                i === 0 ? 'font-medium text-[#74dce5]' : i === 1 ? 'text-[#a7b9c4]' : 'font-normal text-[#a7b9c4]'
              }`}
            >
              {i === 1 ? '•' : ''} {part.trim()}
            </span>
          ))}
        </div>
      )}
      <div className="relative mt-auto h-1 w-full overflow-hidden rounded-xl bg-[#102d40]">
        <div className={`absolute left-0 top-0 h-1 rounded-xl ${accent ? 'bg-[#74dce5]' : 'bg-[#74dce5]'}`} style={{ width: barWidth }} />
      </div>
    </div>
  )
}

// ── Live lot card ────────────────────────────────────────────────────────────
function LiveLotCard({
  auctionId,
  lotLabel,
  title,
  desc,
  bids,
  currentBid,
  estimate,
  reserve,
  reserveMet,
  lastBidder,
  lastBidNote,
  imageSrc,
  timerSeconds,
  nextMin,
}: {
  auctionId: string
  lotLabel: string
  title: string
  desc: string
  bids: number
  currentBid: string
  estimate: string
  reserve: string
  reserveMet: boolean
  lastBidder: string
  lastBidNote: string
  imageSrc: string
  timerSeconds: number
  nextMin: string
}) {
  const countdown = useCountdown(timerSeconds)
  return (
    <div className="flex h-full min-w-0 w-full flex-col gap-5 rounded-xs bg-[#0a2537] p-4 shadow-xl sm:p-5">
      <div className="flex min-w-0 flex-col items-stretch gap-4 lg:flex-row lg:flex-1">
        {/* Image */}
        <div className="relative aspect-[16/9] w-full shrink-0 self-start overflow-hidden rounded-xs bg-[#102d40] lg:aspect-[3/4] lg:w-[36%] lg:min-w-28 lg:max-w-56">
          <img src={imageSrc} alt={title} onError={(event) => { event.currentTarget.style.display = 'none' }} className="h-full w-full object-cover" />
          {/* Live badge */}
          <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-xs bg-[#061b2a]/90 px-2 py-1 backdrop-blur-[6px]">
            <span className="size-2 animate-pulse rounded-full bg-red-300" />
            <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#74dce5]">ĐANG ĐẤU GIÁ</span>
          </div>
          {/* Timer */}
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xs bg-[#061b2a]/90 px-2 py-1.5 backdrop-blur-[6px]">
            <span className="text-xs font-normal uppercase leading-4 tracking-tight text-[#a7b9c4]">CÒN LẠI</span>
            <span className="min-w-0 text-right text-xs font-semibold leading-4 tracking-tight text-[#74dce5]">{countdown}</span>
          </div>
        </div>

        {/* Details */}
        <div className="flex min-w-0 flex-1 flex-col self-stretch">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="min-w-0 break-words text-xs font-semibold uppercase leading-4 tracking-wide text-[#a7b9c4]">{lotLabel}</span>
              <span className="shrink-0 text-xs font-normal leading-4 tracking-tight text-[#74dce5]">{bids} Bids</span>
            </div>
            <h3 className="break-words font-display text-lg font-medium leading-6 tracking-tight text-[#e9f1f5] line-clamp-3 sm:text-xl sm:leading-7">{title}</h3>
            <p className="break-words text-sm leading-relaxed tracking-tight text-[#a7b9c4] line-clamp-3">{desc}</p>
          </div>

          {/* Bid block */}
          <div className="mt-5 flex min-w-0 flex-col gap-2 rounded-xs bg-[#0a2537] px-3 pt-3 pb-4 lg:mt-auto">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#a7b9c4]">
                CURRENT LEADING<br />BID
              </span>
              {reserveMet && (
                <span className="max-w-[55%] break-words text-right text-xs font-normal uppercase leading-5 tracking-tight text-[#74dce5]">
                  RESERVE MET<br />({reserve})
                </span>
              )}
            </div>
            <div className="flex min-w-0 flex-col items-start gap-1">
              <span className="max-w-full break-words text-xl font-medium leading-7 text-[#74dce5] sm:text-2xl sm:leading-8">{currentBid}</span>
              <span className="break-words text-xs leading-4 tracking-tight text-[#a7b9c4]">{estimate}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0 pt-2">
              <Icon name="person" className="shrink-0 text-sm text-[#74dce5]" />
              <span className="break-words text-xs leading-5 tracking-tight text-[#e9f1f5]">{lastBidder}</span>
              <span className="break-words text-xs leading-5 tracking-tight text-[#a7b9c4]">{lastBidNote}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-[#102d40] pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="arrow_forward" className="text-sm text-[#a7b9c4]" />
          <span className="break-words text-xs leading-4 tracking-tight text-[#a7b9c4]">Next Minimum: {nextMin}</span>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end">
          <Link to={`/seller/auction/${encodeURIComponent(auctionId)}`} className="flex min-h-12 max-w-full min-w-0 items-center justify-center gap-1.5 rounded-xs bg-[#102d40] px-3 py-2 text-center text-xs font-semibold uppercase leading-4 tracking-wide text-[#e9f1f5] transition hover:bg-[#1d4155] sm:px-4">
            XEM LƯỢT ĐẶT GIÁ
            <Icon name="chevron_right" className="shrink-0 text-sm" />
          </Link>
        </div>
      </div>
    </div>
  )
}

// ── Consignment row ──────────────────────────────────────────────────────────
function ConsignmentRow({ auction }: { auction: SellerAuction }) {
  const startTime = new Date(auction.start_time)
  const date = Number.isNaN(startTime.getTime())
    ? 'Chưa có lịch'
    : startTime.toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const estimate = `${auction.estimate_low.toLocaleString('en-US')} - ${auction.estimate_high.toLocaleString('en-US')}`
  const status = auction.status === 'SCHEDULED' ? 'Approved' : 'Declined'

  return (
    <Link
      to={`/seller/auction/${encodeURIComponent(auction.auction_id)}`}
      className="grid grid-cols-1 items-center gap-5 rounded-xs bg-[#0a2537] p-5 shadow-sm transition duration-200 hover:bg-[#102d40] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#74dce5] xl:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 items-center gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-xs bg-[#102d40]">
          {auction.image_url && <img src={auction.image_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="break-words text-xs font-semibold uppercase leading-5 tracking-tight text-[#74dce5]">{auction.category}</span>
            <span className="text-xs leading-5 tracking-tight text-[#a7b9c4]">#{auction.auction_id}</span>
          </div>
          <p className="break-words font-display text-lg font-normal leading-6 tracking-tight text-[#e9f1f5]">{auction.product_name}</p>
        </div>
      </div>

      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#a7b9c4]">Phiên</span>
        <p className="break-words text-sm font-medium leading-5 tracking-tight text-[#e9f1f5]">{auction.location} · {auction.format.replaceAll('_', ' ')}</p>
        <div className="flex items-center gap-1 text-[#74dce5]">
          <Icon name="schedule" className="shrink-0 text-xs" />
          <span className="break-words text-xs leading-4 tracking-tight">{date}</span>
        </div>
      </div>

      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#a7b9c4]">Giá ước tính</span>
        <p className="break-words text-base font-medium tabular-nums leading-6 text-[#e9f1f5]">{estimate} ₫</p>
        <p className="text-xs leading-4 tracking-tight text-[#a7b9c4]">Reserve: {auction.reserve_price == null ? 'None' : `${auction.reserve_price.toLocaleString("en-US")} ₫`}</p>
      </div>

      <div className="flex items-center xl:justify-end">
        <span className={`rounded-xs px-3 py-1 text-xs font-semibold uppercase tracking-wide ${status === 'Approved' ? 'bg-[#74dce5]/20 text-[#74dce5]' : 'bg-[#102d40] text-[#a7b9c4]'}`}>
          {status}
        </span>
      </div>
    </Link>
  )
}
// ── Main page ────────────────────────────────────────────────────────────────
function SettlementRow({ auction }: { auction: SellerAuction }) {
  const soldAt = new Date(auction.end_time)
  const settledDate = Number.isNaN(soldAt.getTime())
    ? '-'
    : soldAt.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
  const price = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(auction.hammer_price ?? 0)
  const settled = auction.settlement_status === 'COMPLETED'
  const settlementLabel = settled ? 'Settled' : 'Chờ thanh toán'

  return (
    <div className="grid grid-cols-1 gap-4 px-5 py-5 transition-colors hover:bg-[#102d40]/60 md:grid-cols-2 xl:grid-cols-[minmax(0,2.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_minmax(160px,1fr)] xl:items-center">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xs bg-[#102d40]">
          <Icon name="gavel" className="text-sm text-[#74dce5]" />
        </div>
        <div className="min-w-0">
          <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#a7b9c4]">{auction.auction_id}</span>
          <p className="line-clamp-2 break-words text-sm font-medium leading-5 text-[#e9f1f5]">{auction.product_name}</p>
        </div>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-[#a7b9c4] xl:hidden">Giá chốt</span>
        <p className="text-base font-semibold tabular-nums text-[#e9f1f5]">{price}</p>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-[#a7b9c4] xl:hidden">Ngày bán</span>
        <p className="text-sm text-[#a7b9c4]">{settledDate}</p>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-[#a7b9c4] xl:hidden">Thanh toán</span>
        <p className={`text-sm font-medium ${settled ? 'text-[#74dce5]' : 'text-[#a7b9c4]'}`}>{settlementLabel}</p>
      </div>
    </div>
  )
}
export function SellerDashboardPage() {
  const { user } = useAuth()
  const [summary, setSummary] = useState<SellerAuctionSummary | null>(null)
  const [cataloguedHoldings, setCataloguedHoldings] = useState(0)
  const [featuredAuctions, setFeaturedAuctions] = useState<SellerAuction[]>([])
  const [activeAuctionStart, setActiveAuctionStart] = useState(0)
  const [activeAuctionDirection, setActiveAuctionDirection] = useState<-1 | 1 | null>(null)
  const [activeAuctionFrom, setActiveAuctionFrom] = useState(0)
  const [activeAuctionTarget, setActiveAuctionTarget] = useState<number | null>(null)
  /** Mốc tính thời gian còn lại của các thẻ; useCountdown chỉ đọc giá trị này một lần khi thẻ hiện ra */
  const [featuredLoadedAt, setFeaturedLoadedAt] = useState(() => Date.now())
  const activeAuctionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [upcomingAuctions, setUpcomingAuctions] = useState<SellerAuction[]>([])
  const [upcomingSort, setUpcomingSort] = useState<'SOONEST' | 'LATEST'>('SOONEST')
  const [upcomingPage, setUpcomingPage] = useState(1)
  const [recentSales, setRecentSales] = useState<SellerAuction[]>([])
  const [salesValueLast30Days, setSalesValueLast30Days] = useState(0)
  const [productsSoldLast30Days, setProductsSoldLast30Days] = useState(0)
  const [salesSort, setSalesSort] = useState<'DATE_DESC' | 'DATE_ASC' | 'PRICE_DESC' | 'PRICE_ASC'>('DATE_DESC')
  const [salesPage, setSalesPage] = useState(1)
  useEffect(() => {
    let active = true
    Promise.all([
      sellerAuctionService.mySummary(),
      // Chỉ đếm sản phẩm đã được REVIEW duyệt (BR-MOD-01), ở cả hai kho
      sellerProductService.listMyProducts({ status: 'APPROVED', size: 1 }),
      sellerAuctionService.myAuctions({ tab: 'LIVE', page: 1, size: 100 }),
      loadAllUpcomingAuctions(),
      loadAllEndedAuctions(),
    ])
      .then(([auctionSummary, products, auctions, upcoming, ended]) => {
        if (!active) return
        setSummary(auctionSummary)
        setCataloguedHoldings(products.pagination.total_items)
        setUpcomingAuctions(upcoming.filter((auction) => auction.status === 'SCHEDULED'))
        const soldAuctions = ended.filter((auction) => auction.hammer_price != null)
        const now = Date.now()
        const cutoff = now - THIRTY_DAYS_MS
        const soldLast30Days = soldAuctions.filter((auction) => {
          const endedAt = new Date(auction.end_time).getTime()
          return Number.isFinite(endedAt) && endedAt >= cutoff && endedAt <= now
        })
        setSalesValueLast30Days(soldLast30Days.reduce((total, auction) => total + (auction.hammer_price ?? 0), 0))
        setProductsSoldLast30Days(soldLast30Days.reduce((total, auction) => total + Math.max(auction.lot_count, 1), 0))
        setRecentSales(soldAuctions)
        const live = auctions.data.filter((auction) => auction.status === 'ACTIVE')
        const maxBids = Math.max(1, ...live.map((auction) => auction.bid_count))
        const maxValue = Math.max(1, ...live.map((auction) => auction.current_bid ?? auction.estimate_high ?? 0))
        setFeaturedLoadedAt(Date.now())
        setFeaturedAuctions(live
          .sort((a, b) => Math.max(b.bid_count / maxBids, (b.current_bid ?? b.estimate_high ?? 0) / maxValue)
            - Math.max(a.bid_count / maxBids, (a.current_bid ?? a.estimate_high ?? 0) / maxValue))
          .slice(0, 5))
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  const displayName = user!.user_name
  const sellerEarnings = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(salesValueLast30Days)
  const sortedUpcomingAuctions = [...upcomingAuctions].sort((a, b) => {
    const difference = new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
    return upcomingSort === 'SOONEST' ? difference : -difference
  })
  const upcomingPageSize = 5
  const upcomingPageCount = Math.ceil(sortedUpcomingAuctions.length / upcomingPageSize)
  const visibleUpcomingAuctions = sortedUpcomingAuctions.slice((upcomingPage - 1) * upcomingPageSize, upcomingPage * upcomingPageSize)
  const sortedRecentSales = [...recentSales].sort((a, b) => {
    if (salesSort === 'PRICE_DESC') return (b.hammer_price ?? 0) - (a.hammer_price ?? 0)
    if (salesSort === 'PRICE_ASC') return (a.hammer_price ?? 0) - (b.hammer_price ?? 0)
    const difference = new Date(a.end_time).getTime() - new Date(b.end_time).getTime()
    return salesSort === 'DATE_DESC' ? -difference : difference
  })
  const salesPageSize = 5
  const salesPageCount = Math.ceil(sortedRecentSales.length / salesPageSize)
  const visibleRecentSales = sortedRecentSales.slice((salesPage - 1) * salesPageSize, salesPage * salesPageSize)
  const activeAuctionTrackItems = featuredAuctions.length > 1
    ? [...featuredAuctions, ...featuredAuctions, ...featuredAuctions]
    : featuredAuctions
  const moveActiveAuctionTo = (targetIndex: number) => {
    if (featuredAuctions.length <= 1 || activeAuctionDirection !== null || targetIndex === activeAuctionStart) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) {
      setActiveAuctionStart(targetIndex)
      return
    }
    const forwardSteps = (targetIndex - activeAuctionStart + featuredAuctions.length) % featuredAuctions.length
    const backwardSteps = (activeAuctionStart - targetIndex + featuredAuctions.length) % featuredAuctions.length
    const direction: -1 | 1 = forwardSteps <= backwardSteps ? 1 : -1
    setActiveAuctionFrom(activeAuctionStart)
    setActiveAuctionTarget(targetIndex)
    setActiveAuctionDirection(direction)
    activeAuctionTimer.current = setTimeout(() => {
      setActiveAuctionStart(targetIndex)
      setActiveAuctionTarget(null)
      setActiveAuctionDirection(null)
      activeAuctionTimer.current = null
    }, 620)
  }

  useEffect(() => () => {
    if (activeAuctionTimer.current !== null) clearTimeout(activeAuctionTimer.current)
  }, [])

  const auctionCount = featuredAuctions.length
  const trackTarget = activeAuctionDirection === null ? activeAuctionStart : activeAuctionTarget ?? activeAuctionStart
  let activeAuctionTrackPosition = auctionCount + trackTarget
  if (activeAuctionDirection === 1 && trackTarget < activeAuctionFrom) activeAuctionTrackPosition += auctionCount
  if (activeAuctionDirection === -1 && trackTarget > activeAuctionFrom) activeAuctionTrackPosition -= auctionCount
  const activeAuctionTrackStyle = {
    '--auction-mobile-width': `${auctionCount * 300}%`,
    '--auction-desktop-width': `${auctionCount * 150}%`,
    '--auction-offset': auctionCount > 1 ? `${-(activeAuctionTrackPosition / (auctionCount * 3)) * 100}%` : '0%',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as CSSProperties

  return (
 <div className="min-h-screen">
      <Navbar />

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <div className="h-11" />
      <section className="py-10">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-10 px-4 sm:px-8 lg:gap-16 lg:px-12 xl:px-16">
          {/* Greeting row */}
          <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-end">
            {/* Left: identity + greeting */}
            <div className="flex w-full max-w-[768px] min-w-0 flex-col gap-2">
              <div className="flex min-w-0 items-center gap-4 pb-1">
                {/* Avatar with status dot */}
                <div className="relative">
                  <img
                    src={`https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&size=56&background=292524&color=e7e5e4&bold=true`}
                    alt={displayName}
                    className="size-14 rounded-xl object-cover shadow-xl shadow-[0px_0px_0px_2px_rgba(116,220,229,0.40)]"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-[#74dce5] shadow-[0px_0px_0px_2px_rgba(19,19,19,1)]" />
                </div>
                {/* Name + matricule + firm */}
                <div className="min-w-0 flex flex-col">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1">
                    <span className="font-display text-xl font-medium leading-8 tracking-tight text-[#e9f1f5]">
                      {displayName}
                    </span>
                    <span className="text-xs font-normal leading-4 tracking-tight text-[#a7b9c4]">
                      • Matricule #AV-8803
                    </span>
                  </div>
                  <span className="break-words text-xs font-semibold leading-4 tracking-wide text-[#74dce5]">
                    Cabinet Privé Geneva • Account Rep: Laurent de Montmirail
                  </span>
                </div>
              </div>

              <h1 className="font-display text-4xl font-normal leading-[48px] text-[#e9f1f5]">
                Welcome, Mr. {displayName.split(' ').at(-1) ?? displayName}.
              </h1>
              <p className="mt-2 w-full max-w-[750px] text-sm font-normal leading-[1.6] text-[#a7b9c4]">
                Các phiên đấu giá đang diễn ra của bạn.
              </p>
            </div>

          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="PHIÊN KÝ GỬI ĐANG DIỄN RA"
              value={`${summary?.live ?? 0} Live Auctions`}
              barWidth={summary?.total ? `${Math.round((summary.live / summary.total) * 100)}%` : '0%'}
              accent={false}
            />
            <div className="flex h-full min-h-40 flex-col gap-1 rounded-xs bg-[#0a2537] px-6 pt-6 pb-6 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#a7b9c4]">SẢN PHẨM ĐÃ DUYỆT</span>
                <span className="size-3.5 rounded-sm bg-[#74dce5]" />
              </div>
              <div className="text-3xl font-medium leading-9 font-display text-[#e9f1f5]">{cataloguedHoldings} sản phẩm</div>
              <div className="relative mt-auto h-1 w-full overflow-hidden rounded-xl bg-[#102d40]">
                <div className="absolute left-0 top-0 h-1 w-full rounded-xl bg-[#74dce5]" />
              </div>
            </div>
            <StatCard
              label="SELLER EARNINGS · LAST 30 DAYS"
              value={sellerEarnings}
              barWidth={salesValueLast30Days ? '65%' : '0%'}
              accent
            />
            <StatCard
              label="PRODUCTS SOLD · LAST 30 DAYS"
              value={`${productsSoldLast30Days} sản phẩm đã bán`}
              barWidth={productsSoldLast30Days ? '65%' : '0%'}
              accent={false}
            />
          </div>
        </div>
      </section>

      {/* ── Live Auctions ──────────────────────────────────────────────── */}
      <section id="active-auctions" className="py-12 sm:py-16">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 sm:px-8 lg:px-12 xl:px-16">
          {/* Section header */}
          <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-1">
                <span className="size-2 animate-pulse rounded-full bg-[#74dce5]" />
                <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#74dce5]">
                  TRỰC TIẾP
                </span>
              </div>
              <h2 className="font-display text-4xl font-normal leading-[48px] text-[#e9f1f5]">Phiên đang diễn ra</h2>
              <p className="max-w-[68ch] text-sm font-normal leading-relaxed tracking-tight text-[#a7b9c4]">
                Giá đặt được cập nhật theo thời gian thực.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#a7b9c4]">
                CẬP NHẬT:
              </span>
              <div className="flex items-center gap-1 rounded-xs bg-[#0a2537] px-2 py-1">
                <span className="size-2 rounded-full bg-[#74dce5]" />
                <span className="text-xs font-normal leading-4 tracking-tight text-[#74dce5]">Thời gian thực</span>
              </div>
            </div>
          </div>

          {/* Lot cards */}
          <div className="flex min-w-0 items-stretch">
            <div className="min-w-0 flex-1 overflow-hidden">
              <div
                data-active-direction={featuredAuctions.length <= 1 ? 'single' : activeAuctionDirection === 1 ? 'next' : activeAuctionDirection === -1 ? 'previous' : 'center'}
                className={`seller-auction-track flex items-stretch ${activeAuctionDirection === null ? '' : 'transition-transform duration-[600ms] motion-reduce:transition-none'}`}
                style={activeAuctionTrackStyle}
              >
                {activeAuctionTrackItems.map((auction, index) => {
                  const amount = (value: number | null | undefined) => value == null
                    ? '-'
                    : new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value)
                  const currentBid = auction.current_bid ?? auction.starting_price ?? 0
                  const nextMin = currentBid + (auction.bid_increment ?? 0)
                  const latestBid = auction.bid_history?.at(-1)
                  return (
                    <div
                      key={`${auction.auction_id}-${index}`}
                      className={`box-border flex shrink-0 ${featuredAuctions.length > 1 ? 'px-2' : ''}`}
                      style={{ width: featuredAuctions.length > 1 ? `${100 / (featuredAuctions.length * 3)}%` : '100%' }}
                    >
                      <LiveLotCard
                        auctionId={auction.auction_id}
                        lotLabel={`${auction.category} | ${auction.location}`}
                        title={auction.product_name}
                        desc={auction.description ?? ''}
                        bids={auction.bid_count}
                        currentBid={amount(auction.current_bid)}
                        estimate={`Est. ${amount(auction.estimate_low)} - ${amount(auction.estimate_high)}`}
                        reserve={amount(auction.reserve_price)}
                        reserveMet={auction.reserve_price != null && currentBid >= auction.reserve_price}
                        lastBidder={latestBid?.bidder_label ?? `${auction.bidder_count} bidders`}
                        lastBidNote={latestBid ? 'placed the latest bid' : ''}
                        imageSrc={auction.image_url ?? 'https://placehold.co/212x348/1c1917/44403c'}
                        timerSeconds={Math.max(0, Math.floor((new Date(auction.end_time).getTime() - featuredLoadedAt) / 1000))}
                        nextMin={amount(nextMin)}
                      />
                    </div>
                  )
                })}
                {featuredAuctions.length === 0 && <p className="w-full shrink-0 text-sm text-[#a7b9c4]">Chưa có phiên nào đang diễn ra.</p>}
              </div>
            </div>
          </div>
          {featuredAuctions.length > 0 && (
            <div className="flex justify-center gap-3" aria-label="Chọn phiên">
              <div className="flex gap-3 lg:hidden">
                {featuredAuctions.map((auction, index) => (
                  <button
                    key={`mobile-${auction.auction_id}`}
                    type="button"
                    aria-label={`Xem ${auction.product_name}`}
                    aria-pressed={index === activeAuctionStart}
                    disabled={activeAuctionDirection !== null}
                    onClick={() => moveActiveAuctionTo(index)}
                    className={`size-2.5 rounded-full border border-[#74dce5] transition-colors duration-200 motion-reduce:transition-none ${index === activeAuctionStart ? 'bg-[#74dce5]' : 'bg-[#061b2a]'}`}
                  />
                ))}
              </div>
              <div className="hidden gap-3 lg:flex">
                {featuredAuctions.map((auction, index) => {
                  const nextVisibleAuction = (activeAuctionStart + 1) % featuredAuctions.length
                  const isVisible = index === activeAuctionStart || (featuredAuctions.length > 1 && index === nextVisibleAuction)
                  return (
                    <button
                      key={`desktop-${auction.auction_id}`}
                      type="button"
                      aria-label={`Xem ${auction.product_name}`}
                      aria-pressed={isVisible}
                      disabled={activeAuctionDirection !== null}
                      onClick={() => moveActiveAuctionTo(index)}
                      className={`size-2.5 rounded-full border border-[#74dce5] transition-colors duration-200 motion-reduce:transition-none ${isVisible ? 'bg-[#74dce5]' : 'bg-[#061b2a]'}`}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Upcoming Consignments ──────────────────────────────────────── */}
      <section id="consignments" className="py-16">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 sm:px-8 lg:gap-10 lg:px-12 xl:px-16">
          <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
            <div className="flex min-w-0 flex-col gap-0.5 pt-1.5">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#a7b9c4]">
                SẮP DIỄN RA
              </span>
              <h2 className="font-display text-3xl font-normal leading-tight text-[#e9f1f5] sm:text-4xl sm:leading-[48px]">
                Phiên sắp mở
              </h2>
              <p className="max-w-[68ch] pt-0.5 text-sm font-normal leading-relaxed tracking-tight text-[#a7b9c4]">
                Các phiên bộ phận đấu giá đã lên lịch cho sản phẩm ký gửi của bạn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUpcomingSort((sort) => sort === 'SOONEST' ? 'LATEST' : 'SOONEST')
                setUpcomingPage(1)
              }}
              className="flex items-center gap-1.5 rounded-xs bg-[#102d40] px-4 py-2 transition hover:bg-[#1d4155]"
              aria-label={`Sắp xếp theo giờ mở ${upcomingSort === 'SOONEST' ? 'muộn nhất' : 'sớm nhất'}`}
            >
              <Icon name="filter_list" className="text-sm text-[#e9f1f5]" />
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#e9f1f5]">
                {upcomingSort === 'SOONEST' ? 'MỞ SỚM NHẤT' : 'MỞ MUỘN NHẤT'}
              </span>
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {visibleUpcomingAuctions.map((auction) => <ConsignmentRow key={auction.auction_id} auction={auction} />)}
            {upcomingAuctions.length === 0 && <p className="rounded-xs bg-[#0a2537] p-6 text-sm text-[#a7b9c4]">Chưa có phiên sắp mở.</p>}
          </div>
          {upcomingPageCount > 1 && (
            <div className="flex items-center justify-end gap-4">
              <button
                type="button"
                onClick={() => setUpcomingPage((page) => Math.max(1, page - 1))}
                disabled={upcomingPage === 1}
                className="rounded-xs bg-[#102d40] px-4 py-2 text-sm text-[#e9f1f5] transition hover:bg-[#1d4155] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Trước
              </button>
              <div className="flex items-center gap-2" aria-label="Trang phiên sắp mở">
                {Array.from({ length: upcomingPageCount }, (_, index) => index + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setUpcomingPage(page)}
                    aria-label={`Tới trang ${page}`}
                    aria-current={upcomingPage === page ? 'page' : undefined}
                    className={`size-10 rounded-xs text-sm font-semibold transition ${upcomingPage === page ? 'bg-[#74dce5] text-[#061b2a]' : 'bg-[#102d40] text-[#e9f1f5] hover:bg-[#1d4155]'}`}
                  >
                    {page}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setUpcomingPage((page) => Math.min(upcomingPageCount, page + 1))}
                disabled={upcomingPage === upcomingPageCount}
                className="rounded-xs bg-[#102d40] px-4 py-2 text-sm text-[#e9f1f5] transition hover:bg-[#1d4155] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ── Settlement Receipts ─────────────────────────────────────────── */}
      <section id="settlements" className="pb-16">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 sm:px-8 lg:gap-10 lg:px-12 xl:px-16">
          <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
            <div className="flex min-w-0 flex-col gap-0.5 pt-1.5">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#a7b9c4]">
                ĐÃ BÁN
              </span>
              <h2 className="font-display text-4xl font-normal leading-[48px] text-[#e9f1f5]">
                Sản phẩm bán gần đây
              </h2>
              <p className="pt-0.5 text-sm font-normal leading-relaxed tracking-tight text-[#a7b9c4]">
                Sản phẩm đã bán qua đấu giá gần đây.
              </p>
            </div>
            <label className="flex items-center gap-1.5 rounded-xs bg-[#102d40] px-3 py-2 transition hover:bg-[#1d4155]">
              <Icon name="filter_list" className="text-sm text-[#e9f1f5]" />
              <span className="sr-only">Sắp xếp</span>
              <select
                value={salesSort}
                onChange={(event) => {
                  setSalesSort(event.target.value as typeof salesSort)
                  setSalesPage(1)
                }}
                className="cursor-pointer appearance-none bg-transparent text-xs font-semibold uppercase leading-4 tracking-wide text-[#e9f1f5] outline-none"
                aria-label="Sắp xếp sản phẩm đã bán"
                style={{ colorScheme: 'dark' }}
              >
                <option className="bg-[#102d40] text-[#e9f1f5]" value="DATE_DESC">MỚI NHẤT</option>
                <option className="bg-[#102d40] text-[#e9f1f5]" value="DATE_ASC">CŨ NHẤT</option>
                <option className="bg-[#102d40] text-[#e9f1f5]" value="PRICE_DESC">GIÁ: CAO → THẤP</option>
                <option className="bg-[#102d40] text-[#e9f1f5]" value="PRICE_ASC">GIÁ: THẤP → CAO</option>
              </select>
            </label>
          </div>

          <div className="overflow-hidden rounded-xs bg-[#0a2537] shadow-sm divide-y divide-[#102d40]/50">
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_minmax(160px,1fr)] items-center gap-4 bg-[#061b2a] px-5 py-3 xl:grid">
              {['ITEM', 'GIÁ CHỐT', 'NGÀY BÁN', 'SETTLEMENT'].map((heading) => (
                <span key={heading} className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#a7b9c4]">{heading}</span>
              ))}
            </div>
            {visibleRecentSales.map((auction) => <SettlementRow key={auction.auction_id} auction={auction} />)}
            {recentSales.length === 0 && <p className="p-6 text-sm text-[#a7b9c4]">Chưa có sản phẩm nào bán gần đây.</p>}
          </div>
          {salesPageCount > 1 && (
            <div className="flex items-center justify-end gap-4">
              <button
                type="button"
                onClick={() => setSalesPage((page) => Math.max(1, page - 1))}
                disabled={salesPage === 1}
                className="rounded-xs bg-[#102d40] px-4 py-2 text-sm text-[#e9f1f5] transition hover:bg-[#1d4155] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Trước
              </button>
              <div className="flex items-center gap-2" aria-label="Trang sản phẩm đã bán">
                {Array.from({ length: salesPageCount }, (_, index) => index + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setSalesPage(page)}
                    aria-label={`Tới trang ${page}`}
                    aria-current={salesPage === page ? 'page' : undefined}
                    className={`size-10 rounded-xs text-sm font-semibold transition ${salesPage === page ? 'bg-[#74dce5] text-[#061b2a]' : 'bg-[#102d40] text-[#e9f1f5] hover:bg-[#1d4155]'}`}
                  >
                    {page}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSalesPage((page) => Math.min(salesPageCount, page + 1))}
                disabled={salesPage === salesPageCount}
                className="rounded-xs bg-[#102d40] px-4 py-2 text-sm text-[#e9f1f5] transition hover:bg-[#1d4155] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </section>

      <Footer />
    </div>
  )
}
