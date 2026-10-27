import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { Icon } from '../components/common/Icon'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { productService } from '../services/productService'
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
    <div className="flex h-full min-h-40 flex-col gap-1 rounded-xs bg-[#1D1D1D] px-6 pt-6 pb-6 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#A6A29C]">{label}</span>
        <span className={`size-3.5 rounded-sm ${accent ? 'bg-[#FFD43B]' : 'bg-[#FFD43B]'}`} />
      </div>
      <div className={`text-3xl font-medium leading-9 font-display ${accent ? 'text-[#FFD43B]' : 'text-[#F5F1E8]'}`}>
        {value}
        {accent && <span className="ml-1 text-xs font-normal leading-5 tracking-tight text-[#A6A29C]">USD</span>}
      </div>
      {sub && (
        <div className="flex items-center gap-1.5 pt-1 pb-1">
          {sub.split('•').map((part, i) => (
            <span
              key={i}
              className={`text-xs leading-4 ${
                i === 0 ? 'font-medium text-[#FFD43B]' : i === 1 ? 'text-[#A6A29C]' : 'font-normal text-[#A6A29C]'
              }`}
            >
              {i === 1 ? '•' : ''} {part.trim()}
            </span>
          ))}
        </div>
      )}
      <div className="relative mt-auto h-1 w-full overflow-hidden rounded-xl bg-[#292929]">
        <div className={`absolute left-0 top-0 h-1 rounded-xl ${accent ? 'bg-[#FFD43B]' : 'bg-[#FFD43B]'}`} style={{ width: barWidth }} />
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
    <div className="flex h-full min-w-0 w-full flex-col gap-5 rounded-xs bg-[#1D1D1D] p-4 shadow-xl sm:p-5">
      <div className="flex min-w-0 flex-col items-stretch gap-4 lg:flex-row lg:flex-1">
        {/* Image */}
        <div className="relative aspect-[16/9] w-full shrink-0 self-start overflow-hidden rounded-xs bg-[#292929] lg:aspect-[3/4] lg:w-[36%] lg:min-w-28 lg:max-w-56">
          <img src={imageSrc} alt={title} onError={(event) => { event.currentTarget.style.display = 'none' }} className="h-full w-full object-cover" />
          {/* Live badge */}
          <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-xs bg-[#111111]/90 px-2 py-1 backdrop-blur-[6px]">
            <span className="size-2 animate-pulse rounded-full bg-red-300" />
            <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#FFD43B]">LIVE ROSTRUM</span>
          </div>
          {/* Timer */}
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xs bg-[#111111]/90 px-2 py-1.5 backdrop-blur-[6px]">
            <span className="text-xs font-normal uppercase leading-4 tracking-tight text-[#A6A29C]">TIME LEFT</span>
            <span className="min-w-0 text-right text-xs font-semibold leading-4 tracking-tight text-[#FFD43B]">{countdown}</span>
          </div>
        </div>

        {/* Details */}
        <div className="flex min-w-0 flex-1 flex-col self-stretch">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="min-w-0 break-words text-xs font-semibold uppercase leading-4 tracking-wide text-[#A6A29C]">{lotLabel}</span>
              <span className="shrink-0 text-xs font-normal leading-4 tracking-tight text-[#FFD43B]">{bids} Bids</span>
            </div>
            <h3 className="break-words font-display text-lg font-medium leading-6 tracking-tight text-[#F5F1E8] line-clamp-3 sm:text-xl sm:leading-7">{title}</h3>
            <p className="break-words text-[13px] leading-5 tracking-tight text-[#A6A29C] line-clamp-3">{desc}</p>
          </div>

          {/* Bid block */}
          <div className="mt-5 flex min-w-0 flex-col gap-2 rounded-xs bg-[#1D1D1D] px-3 pt-3 pb-4 lg:mt-auto">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#A6A29C]">
                CURRENT LEADING<br />BID
              </span>
              {reserveMet && (
                <span className="max-w-[55%] break-words text-right text-xs font-normal uppercase leading-5 tracking-tight text-[#FFD43B]">
                  RESERVE MET<br />({reserve})
                </span>
              )}
            </div>
            <div className="flex min-w-0 flex-col items-start gap-1">
              <span className="max-w-full break-words text-xl font-medium leading-7 text-[#FFD43B] sm:text-2xl sm:leading-8">{currentBid}</span>
              <span className="break-words text-xs leading-4 tracking-tight text-[#A6A29C]">{estimate}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0 pt-2">
              <Icon name="person" className="shrink-0 text-sm text-[#FFD43B]" />
              <span className="break-words text-xs leading-5 tracking-tight text-[#F5F1E8]">{lastBidder}</span>
              <span className="break-words text-xs leading-5 tracking-tight text-[#A6A29C]">{lastBidNote}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-[#292929] pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="arrow_forward" className="text-sm text-[#A6A29C]" />
          <span className="break-words text-xs leading-4 tracking-tight text-[#A6A29C]">Next Minimum: {nextMin}</span>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end">
          <Link to={`/seller/auction/${encodeURIComponent(auctionId)}`} className="flex min-h-12 max-w-full min-w-0 items-center justify-center gap-1.5 rounded-xs bg-[#292929] px-3 py-2 text-center text-xs font-semibold uppercase leading-4 tracking-wide text-[#F5F1E8] transition hover:bg-[#333333] sm:px-4">
            VIEW BID LOG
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
    ? 'Date to be announced'
    : startTime.toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const estimate = `${auction.estimate_low.toLocaleString('en-US')} - ${auction.estimate_high.toLocaleString('en-US')}`
  const status = auction.status === 'SCHEDULED' ? 'Approved' : 'Declined'

  return (
    <Link
      to={`/seller/auction/${encodeURIComponent(auction.auction_id)}`}
      className="grid grid-cols-1 items-center gap-5 rounded-xs bg-[#1D1D1D] p-5 shadow-sm transition duration-200 hover:bg-[#292929] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD43B] xl:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 items-center gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-xs bg-[#292929]">
          {auction.image_url && <img src={auction.image_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="break-words text-xs font-semibold uppercase leading-5 tracking-tight text-[#FFD43B]">{auction.category}</span>
            <span className="text-xs leading-5 tracking-tight text-[#A6A29C]">#{auction.auction_id}</span>
          </div>
          <p className="break-words font-display text-lg font-normal leading-6 tracking-tight text-[#F5F1E8]">{auction.title}</p>
        </div>
      </div>

      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#A6A29C]">Assigned Session</span>
        <p className="break-words text-sm font-medium leading-5 tracking-tight text-[#F5F1E8]">{auction.location} · {auction.format.replaceAll('_', ' ')}</p>
        <div className="flex items-center gap-1 text-[#FFD43B]">
          <Icon name="schedule" className="shrink-0 text-xs" />
          <span className="break-words text-xs leading-4 tracking-tight">{date}</span>
        </div>
      </div>

      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#A6A29C]">Curator Estimate</span>
        <p className="break-words text-base font-medium leading-6 text-[#F5F1E8]">${estimate}</p>
        <p className="text-xs leading-4 tracking-tight text-[#A6A29C]">Reserve: {auction.reserve_price == null ? 'None' : `$${auction.reserve_price.toLocaleString('en-US')}`}</p>
      </div>

      <div className="flex items-center xl:justify-end">
        <span className={`rounded-xs px-3 py-1 text-xs font-semibold uppercase tracking-wide ${status === 'Approved' ? 'bg-[#FFD43B]/20 text-[#FFD43B]' : 'bg-[#292929] text-[#A6A29C]'}`}>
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
  const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(auction.hammer_price ?? 0)
  const settled = auction.settlement_status === 'COMPLETED'
  const settlementLabel = settled ? 'Settled' : 'Awaiting payment'

  return (
    <div className="grid grid-cols-1 gap-4 px-5 py-5 transition-colors hover:bg-[#292929]/60 md:grid-cols-2 xl:grid-cols-[minmax(0,2.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_minmax(160px,1fr)] xl:items-center">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xs bg-[#292929]">
          <Icon name="gavel" className="text-sm text-[#FFD43B]" />
        </div>
        <div className="min-w-0">
          <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#A6A29C]">{auction.auction_id}</span>
          <p className="line-clamp-2 break-words text-sm font-medium leading-5 text-[#F5F1E8]">{auction.title}</p>
        </div>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-[#A6A29C] xl:hidden">Hammer price</span>
        <p className="text-base font-semibold text-[#F5F1E8]">{price}</p>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-[#A6A29C] xl:hidden">Sold on</span>
        <p className="text-sm text-[#A6A29C]">{settledDate}</p>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-[#A6A29C] xl:hidden">Settlement</span>
        <p className={`text-sm font-medium ${settled ? 'text-[#FFD43B]' : 'text-[#A6A29C]'}`}>{settlementLabel}</p>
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
  const activeAuctionFrom = useRef(0)
  const activeAuctionTarget = useRef<number | null>(null)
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
      productService.myProducts({ page: 1, size: 1 }),
      sellerAuctionService.myAuctions({ tab: 'LIVE', page: 1, size: 100 }),
      loadAllUpcomingAuctions(),
      loadAllEndedAuctions(),
    ])
      .then(([auctionSummary, products, auctions, upcoming, ended]) => {
        if (!active) return
        setSummary(auctionSummary)
        setCataloguedHoldings(products.total)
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
        setFeaturedAuctions(live
          .sort((a, b) => Math.max(b.bid_count / maxBids, (b.current_bid ?? b.estimate_high ?? 0) / maxValue)
            - Math.max(a.bid_count / maxBids, (a.current_bid ?? a.estimate_high ?? 0) / maxValue))
          .slice(0, 5))
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  const displayName = user!.user_name
  const sellerEarnings = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(salesValueLast30Days)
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
    activeAuctionFrom.current = activeAuctionStart
    activeAuctionTarget.current = targetIndex
    setActiveAuctionDirection(direction)
    activeAuctionTimer.current = setTimeout(() => {
      setActiveAuctionStart(targetIndex)
      activeAuctionTarget.current = null
      setActiveAuctionDirection(null)
      activeAuctionTimer.current = null
    }, 620)
  }

  useEffect(() => () => {
    if (activeAuctionTimer.current !== null) clearTimeout(activeAuctionTimer.current)
  }, [])

  const auctionCount = featuredAuctions.length
  const trackTarget = activeAuctionDirection === null ? activeAuctionStart : activeAuctionTarget.current ?? activeAuctionStart
  let activeAuctionTrackPosition = auctionCount + trackTarget
  if (activeAuctionDirection === 1 && trackTarget < activeAuctionFrom.current) activeAuctionTrackPosition += auctionCount
  if (activeAuctionDirection === -1 && trackTarget > activeAuctionFrom.current) activeAuctionTrackPosition -= auctionCount
  const activeAuctionTrackStyle = {
    '--auction-mobile-width': `${auctionCount * 300}%`,
    '--auction-desktop-width': `${auctionCount * 150}%`,
    '--auction-offset': auctionCount > 1 ? `${-(activeAuctionTrackPosition / (auctionCount * 3)) * 100}%` : '0%',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as CSSProperties

  return (
    <div className="min-h-screen bg-[#111111]">
      <Navbar />

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <div className="h-11 bg-[#111111]" />
      <section className="bg-[#111111] py-10">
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
                    className="size-14 rounded-xl object-cover shadow-xl shadow-[0px_0px_0px_2px_rgba(242,202,80,0.40)]"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-[#FFD43B] shadow-[0px_0px_0px_2px_rgba(19,19,19,1)]" />
                </div>
                {/* Name + matricule + firm */}
                <div className="min-w-0 flex flex-col">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1">
                    <span className="font-display text-xl font-medium leading-8 tracking-tight text-[#F5F1E8]">
                      {displayName}
                    </span>
                    <span className="text-xs font-normal leading-4 tracking-tight text-[#A6A29C]">
                      • Matricule #AV-8803
                    </span>
                  </div>
                  <span className="break-words text-xs font-semibold leading-4 tracking-wide text-[#FFD43B]">
                    Cabinet Privé Geneva • Account Rep: Laurent de Montmirail
                  </span>
                </div>
              </div>

              <h1 className="font-display text-4xl font-normal leading-[48px] text-[#F5F1E8]">
                Welcome, Mr. {displayName.split(' ').at(-1) ?? displayName}.
              </h1>
              <p className="mt-2 w-full max-w-[750px] text-sm font-normal leading-[1.6] text-[#A6A29C]">
                Live auctions across Geneva, London, and New York, attracting international collectors.
              </p>
            </div>

          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="ACTIVE CONSIGNED AUCTIONS"
              value={`${summary?.live ?? 0} Live Auctions`}
              barWidth={summary?.total ? `${Math.round((summary.live / summary.total) * 100)}%` : '0%'}
              accent={false}
            />
            <div className="flex h-full min-h-40 flex-col gap-1 rounded-xs bg-[#1D1D1D] px-6 pt-6 pb-6 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#A6A29C]">SELLER INVENTORY</span>
                <span className="size-3.5 rounded-sm bg-[#FFD43B]" />
              </div>
              <div className="text-3xl font-medium leading-9 font-display text-[#F5F1E8]">{cataloguedHoldings} Products</div>
              <div className="relative mt-auto h-1 w-full overflow-hidden rounded-xl bg-[#292929]">
                <div className="absolute left-0 top-0 h-1 w-full rounded-xl bg-[#FFD43B]" />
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
              value={`${productsSoldLast30Days} Products Sold`}
              barWidth={productsSoldLast30Days ? '65%' : '0%'}
              accent={false}
            />
          </div>
        </div>
      </section>

      {/* ── Live Auctions ──────────────────────────────────────────────── */}
      <section id="active-auctions" className="bg-[#111111] py-12 sm:py-16">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 sm:px-8 lg:px-12 xl:px-16">
          {/* Section header */}
          <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-1">
                <span className="size-2 animate-pulse rounded-full bg-[#FFD43B]" />
                <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#FFD43B]">
                  ROSTRUM LIVE FEED
                </span>
              </div>
              <h2 className="font-display text-4xl font-normal leading-[48px] text-[#F5F1E8]">Your Active Auctions</h2>
              <p className="max-w-[68ch] text-[13px] font-normal leading-5 tracking-tight text-[#A6A29C]">
                Live bids being entered in real time across Canton and transatlantic tele-bidding hubs.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#A6A29C]">
                SYNC FREQUENCY:
              </span>
              <div className="flex items-center gap-1 rounded-xs bg-[#1D1D1D] px-2 py-1">
                <span className="size-2 rounded-full bg-[#FFD43B]" />
                <span className="text-xs font-normal leading-4 tracking-tight text-[#FFD43B]">Real-Time WebSocket</span>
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
                    : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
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
                        title={auction.title}
                        desc={auction.description ?? ''}
                        bids={auction.bid_count}
                        currentBid={amount(auction.current_bid)}
                        estimate={`Est. ${amount(auction.estimate_low)} - ${amount(auction.estimate_high)}`}
                        reserve={amount(auction.reserve_price)}
                        reserveMet={auction.reserve_price != null && currentBid >= auction.reserve_price}
                        lastBidder={latestBid?.bidder_label ?? `${auction.bidder_count} bidders`}
                        lastBidNote={latestBid ? 'placed the latest bid' : ''}
                        imageSrc={auction.image_url ?? 'https://placehold.co/212x348/1c1917/44403c'}
                        timerSeconds={Math.max(0, Math.floor((new Date(auction.end_time).getTime() - Date.now()) / 1000))}
                        nextMin={amount(nextMin)}
                      />
                    </div>
                  )
                })}
                {featuredAuctions.length === 0 && <p className="w-full shrink-0 text-sm text-[#A6A29C]">No active auctions right now.</p>}
              </div>
            </div>
          </div>
          {featuredAuctions.length > 0 && (
            <div className="flex justify-center gap-3" aria-label="Choose active auction">
              <div className="flex gap-3 lg:hidden">
                {featuredAuctions.map((auction, index) => (
                  <button
                    key={`mobile-${auction.auction_id}`}
                    type="button"
                    aria-label={`Show ${auction.title}`}
                    aria-pressed={index === activeAuctionStart}
                    disabled={activeAuctionDirection !== null}
                    onClick={() => moveActiveAuctionTo(index)}
                    className={`size-2.5 rounded-full border border-[#FFD43B] transition-colors duration-200 motion-reduce:transition-none ${index === activeAuctionStart ? 'bg-[#FFD43B]' : 'bg-[#111111]'}`}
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
                      aria-label={`Show ${auction.title}`}
                      aria-pressed={isVisible}
                      disabled={activeAuctionDirection !== null}
                      onClick={() => moveActiveAuctionTo(index)}
                      className={`size-2.5 rounded-full border border-[#FFD43B] transition-colors duration-200 motion-reduce:transition-none ${isVisible ? 'bg-[#FFD43B]' : 'bg-[#111111]'}`}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Upcoming Consignments ──────────────────────────────────────── */}
      <section id="consignments" className="bg-[#111111] py-16">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 sm:px-8 lg:gap-10 lg:px-12 xl:px-16">
          <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
            <div className="flex min-w-0 flex-col gap-0.5 pt-1.5">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#A6A29C]">
                SCHEDULED CATALOGUES
              </span>
              <h2 className="font-display text-3xl font-normal leading-tight text-[#F5F1E8] sm:text-4xl sm:leading-[48px]">
                Upcoming Consignments &amp; Cataloged Sales
              </h2>
              <p className="max-w-[68ch] pt-0.5 text-[13px] font-normal leading-5 tracking-tight text-[#A6A29C]">
                Pending publication schedules, specialist appraisals, and print monograph inclusion.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUpcomingSort((sort) => sort === 'SOONEST' ? 'LATEST' : 'SOONEST')
                setUpcomingPage(1)
              }}
              className="flex items-center gap-1.5 rounded-xs bg-[#292929] px-4 py-2 transition hover:bg-[#333333]"
              aria-label={`Sort by ${upcomingSort === 'SOONEST' ? 'latest' : 'soonest'} start time`}
            >
              <Icon name="filter_list" className="text-sm text-[#F5F1E8]" />
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#F5F1E8]">
                {upcomingSort === 'SOONEST' ? 'STARTING SOONEST' : 'STARTING LATEST'}
              </span>
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {visibleUpcomingAuctions.map((auction) => <ConsignmentRow key={auction.auction_id} auction={auction} />)}
            {upcomingAuctions.length === 0 && <p className="rounded-xs bg-[#1D1D1D] p-6 text-sm text-[#A6A29C]">No upcoming auctions.</p>}
          </div>
          {upcomingPageCount > 1 && (
            <div className="flex items-center justify-end gap-4">
              <button
                type="button"
                onClick={() => setUpcomingPage((page) => Math.max(1, page - 1))}
                disabled={upcomingPage === 1}
                className="rounded-xs bg-[#292929] px-4 py-2 text-sm text-[#F5F1E8] transition hover:bg-[#333333] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <div className="flex items-center gap-2" aria-label="Upcoming auctions pages">
                {Array.from({ length: upcomingPageCount }, (_, index) => index + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setUpcomingPage(page)}
                    aria-label={`Go to page ${page}`}
                    aria-current={upcomingPage === page ? 'page' : undefined}
                    className={`size-10 rounded-xs text-sm font-semibold transition ${upcomingPage === page ? 'bg-[#FFD43B] text-[#111111]' : 'bg-[#292929] text-[#F5F1E8] hover:bg-[#333333]'}`}
                  >
                    {page}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setUpcomingPage((page) => Math.min(upcomingPageCount, page + 1))}
                disabled={upcomingPage === upcomingPageCount}
                className="rounded-xs bg-[#292929] px-4 py-2 text-sm text-[#F5F1E8] transition hover:bg-[#333333] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ── Settlement Receipts ─────────────────────────────────────────── */}
      <section id="settlements" className="bg-[#111111] pb-16">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 sm:px-8 lg:gap-10 lg:px-12 xl:px-16">
          <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
            <div className="flex min-w-0 flex-col gap-0.5 pt-1.5">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-[#A6A29C]">
                FINANCIAL DISCRETION &amp; BANKING
              </span>
              <h2 className="font-display text-4xl font-normal leading-[48px] text-[#F5F1E8]">
                Recently Sold Items
              </h2>
              <p className="pt-0.5 text-sm font-normal leading-5 tracking-tight text-[#A6A29C]">
                The latest items sold in your auctions.
              </p>
            </div>
            <label className="flex items-center gap-1.5 rounded-xs bg-[#292929] px-3 py-2 transition hover:bg-[#333333]">
              <Icon name="filter_list" className="text-sm text-[#F5F1E8]" />
              <span className="sr-only">Sort sold items</span>
              <select
                value={salesSort}
                onChange={(event) => {
                  setSalesSort(event.target.value as typeof salesSort)
                  setSalesPage(1)
                }}
                className="cursor-pointer appearance-none bg-transparent text-xs font-semibold uppercase leading-4 tracking-wide text-[#F5F1E8] outline-none"
                aria-label="Sort sold items"
                style={{ colorScheme: 'dark' }}
              >
                <option className="bg-[#292929] text-[#F5F1E8]" value="DATE_DESC">DATE: NEWEST</option>
                <option className="bg-[#292929] text-[#F5F1E8]" value="DATE_ASC">DATE: OLDEST</option>
                <option className="bg-[#292929] text-[#F5F1E8]" value="PRICE_DESC">PRICE: HIGH TO LOW</option>
                <option className="bg-[#292929] text-[#F5F1E8]" value="PRICE_ASC">PRICE: LOW TO HIGH</option>
              </select>
            </label>
          </div>

          <div className="overflow-hidden rounded-xs bg-[#1D1D1D] shadow-sm divide-y divide-[#292929]/50">
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_minmax(160px,1fr)] items-center gap-4 bg-[#111111] px-5 py-3 xl:grid">
              {['ITEM', 'HAMMER PRICE', 'SOLD ON', 'SETTLEMENT'].map((heading) => (
                <span key={heading} className="text-xs font-semibold uppercase leading-4 tracking-wider text-[#A6A29C]">{heading}</span>
              ))}
            </div>
            {visibleRecentSales.map((auction) => <SettlementRow key={auction.auction_id} auction={auction} />)}
            {recentSales.length === 0 && <p className="p-6 text-sm text-[#A6A29C]">No recently sold items.</p>}
          </div>
          {salesPageCount > 1 && (
            <div className="flex items-center justify-end gap-4">
              <button
                type="button"
                onClick={() => setSalesPage((page) => Math.max(1, page - 1))}
                disabled={salesPage === 1}
                className="rounded-xs bg-[#292929] px-4 py-2 text-sm text-[#F5F1E8] transition hover:bg-[#333333] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <div className="flex items-center gap-2" aria-label="Recently sold items pages">
                {Array.from({ length: salesPageCount }, (_, index) => index + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setSalesPage(page)}
                    aria-label={`Go to page ${page}`}
                    aria-current={salesPage === page ? 'page' : undefined}
                    className={`size-10 rounded-xs text-sm font-semibold transition ${salesPage === page ? 'bg-[#FFD43B] text-[#111111]' : 'bg-[#292929] text-[#F5F1E8] hover:bg-[#333333]'}`}
                  >
                    {page}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSalesPage((page) => Math.min(salesPageCount, page + 1))}
                disabled={salesPage === salesPageCount}
                className="rounded-xs bg-[#292929] px-4 py-2 text-sm text-[#F5F1E8] transition hover:bg-[#333333] disabled:cursor-not-allowed disabled:opacity-40"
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
