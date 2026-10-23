import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { Icon } from '../components/common/Icon'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { productService } from '../services/productService'
import type { SellerAuction, SellerAuctionSummary } from '../types/sellerAuction'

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
    <div className="flex h-full min-h-40 flex-col gap-1 rounded-xs bg-stone-900 px-6 pt-6 pb-6 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-stone-300">{label}</span>
        <span className={`size-3.5 rounded-sm ${accent ? 'bg-amber-300' : 'bg-stone-300'}`} />
      </div>
      <div className={`text-3xl font-medium leading-9 font-display ${accent ? 'text-amber-300' : 'text-stone-200'}`}>
        {value}
        {accent && <span className="ml-1 text-[10px] font-normal leading-5 tracking-tight text-stone-300">USD</span>}
      </div>
      {sub && (
        <div className="flex items-center gap-1.5 pt-1 pb-1">
          {sub.split('•').map((part, i) => (
            <span
              key={i}
              className={`text-xs leading-4 ${
                i === 0 ? 'font-medium text-amber-300' : i === 1 ? 'text-stone-400' : 'font-normal text-stone-300'
              }`}
            >
              {i === 1 ? '•' : ''} {part.trim()}
            </span>
          ))}
        </div>
      )}
      <div className="relative mt-auto h-1 w-full overflow-hidden rounded-xl bg-neutral-700">
        <div className={`absolute left-0 top-0 h-1 rounded-xl ${accent ? 'bg-amber-300' : 'bg-stone-300'}`} style={{ width: barWidth }} />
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
    <div className="flex h-full min-h-[480px] min-w-0 w-full flex-col justify-between gap-8 overflow-hidden rounded-xs bg-stone-900 p-6 shadow-xl">
      <div className="flex min-w-0 flex-1 items-start gap-5">
        {/* Image */}
        <div className="relative h-[300px] w-[38%] min-w-32 shrink-0 overflow-hidden rounded-xs bg-zinc-800">
          <img src={imageSrc} alt={title} onError={(event) => { event.currentTarget.style.display = 'none' }} className="h-full w-full object-cover" />
          {/* Live badge */}
          <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-xs bg-stone-950/90 px-2 py-1 backdrop-blur-[6px]">
            <span className="size-2 animate-pulse rounded-full bg-red-300" />
            <span className="text-[10px] font-semibold uppercase leading-5 tracking-wide text-amber-300">LIVE ROSTRUM</span>
          </div>
          {/* Timer */}
          <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xs bg-stone-950/90 px-2 py-1.5 backdrop-blur-[6px]">
            <span className="text-[10px] font-normal uppercase leading-5 tracking-tight text-stone-300">TIME LEFT</span>
            <span className="text-xs font-semibold leading-4 tracking-tight text-amber-300">{countdown}</span>
          </div>
        </div>

        {/* Details */}
        <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="min-w-0 break-words text-xs font-semibold uppercase leading-4 tracking-wide text-stone-300">{lotLabel}</span>
              <span className="shrink-0 text-xs font-normal leading-4 tracking-tight text-amber-300">{bids} Bids</span>
            </div>
            <h3 className="break-words font-display text-xl font-medium leading-7 tracking-tight text-stone-200 line-clamp-3">{title}</h3>
            <p className="break-words text-xs leading-4 tracking-tight text-stone-300 line-clamp-3">{desc}</p>
          </div>

          {/* Bid block */}
          <div className="mt-5 flex min-w-0 flex-col gap-2 rounded-xs bg-stone-900 px-3 pt-3 pb-4">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">
                CURRENT LEADING<br />BID
              </span>
              {reserveMet && (
                <span className="max-w-[55%] break-words text-right text-[10px] font-normal uppercase leading-5 tracking-tight text-amber-300">
                  RESERVE MET<br />({reserve})
                </span>
              )}
            </div>
            <div className="flex min-w-0 flex-col items-start gap-1">
              <span className="max-w-full break-all text-2xl font-medium leading-8 text-amber-300">{currentBid}</span>
              <span className="break-words text-xs leading-4 tracking-tight text-stone-300">{estimate}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0 pt-2">
              <Icon name="person" className="shrink-0 text-sm text-amber-300" />
              <span className="break-words text-xs leading-5 tracking-tight text-stone-200">{lastBidder}</span>
              <span className="break-words text-xs leading-5 tracking-tight text-stone-300">{lastBidNote}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-700/60 pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="arrow_forward" className="text-sm text-stone-400" />
          <span className="break-words text-xs leading-4 tracking-tight text-stone-300">Next Minimum: {nextMin}</span>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end">
          <Link to={`/seller/auction/${encodeURIComponent(auctionId)}`} className="flex max-w-full items-center justify-center gap-1.5 rounded-xs bg-zinc-800 px-4 py-2 text-center text-xs font-semibold uppercase leading-4 tracking-wide text-stone-200 transition hover:bg-zinc-700">
            MANAGE AUCTION &amp; VIEW BID LOG
            <Icon name="chevron_right" className="text-sm" />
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
      className="grid grid-cols-1 items-center gap-5 rounded-xs bg-stone-900 p-5 shadow-sm transition duration-200 hover:bg-stone-800 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 xl:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 items-center gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-xs bg-zinc-800">
          {auction.image_url && <img src={auction.image_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="text-[10px] font-semibold uppercase leading-5 tracking-tight text-amber-300">{auction.category}</span>
            <span className="text-xs leading-5 tracking-tight text-stone-400">#{auction.auction_id}</span>
          </div>
          <p className="break-words font-display text-lg font-normal leading-6 tracking-tight text-stone-200">{auction.title}</p>
          {auction.description && <p className="line-clamp-2 break-words text-xs leading-4 text-stone-300">{auction.description}</p>}
        </div>
      </div>

      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">Assigned Session</span>
        <p className="break-words text-sm font-medium leading-5 tracking-tight text-stone-200">{auction.location} · {auction.format.replaceAll('_', ' ')}</p>
        <div className="flex items-center gap-1 text-amber-300">
          <Icon name="schedule" className="shrink-0 text-xs" />
          <span className="break-words text-xs leading-4 tracking-tight">{date}</span>
        </div>
      </div>

      <div className="min-w-0">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">Curator Estimate</span>
        <p className="break-words text-base font-medium leading-6 text-stone-200">${estimate}</p>
        <p className="text-xs leading-4 tracking-tight text-stone-300">Reserve: {auction.reserve_price == null ? 'None' : `$${auction.reserve_price.toLocaleString('en-US')}`}</p>
      </div>

      <div className="flex items-center xl:justify-end">
        <span className={`rounded-xs px-3 py-1 text-xs font-semibold uppercase tracking-wide ${status === 'Approved' ? 'bg-amber-400/20 text-amber-300' : 'bg-neutral-700 text-stone-300'}`}>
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
    <div className="grid grid-cols-1 gap-4 px-5 py-5 transition-colors hover:bg-stone-800/60 md:grid-cols-2 xl:grid-cols-[minmax(0,2.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_minmax(160px,1fr)] xl:items-center">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xs bg-zinc-800">
          <Icon name="gavel" className="text-sm text-amber-300" />
        </div>
        <div className="min-w-0">
          <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-400">{auction.auction_id}</span>
          <p className="line-clamp-2 break-words text-sm font-medium leading-5 text-stone-200">{auction.title}</p>
        </div>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-stone-400 xl:hidden">Hammer price</span>
        <p className="text-base font-semibold text-stone-200">{price}</p>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-stone-400 xl:hidden">Sold on</span>
        <p className="text-sm text-stone-300">{settledDate}</p>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase text-stone-400 xl:hidden">Settlement</span>
        <p className={`text-sm font-medium ${settled ? 'text-amber-300' : 'text-stone-300'}`}>{settlementLabel}</p>
      </div>
    </div>
  )
}
export function SellerDashboardPage() {
  const { user } = useAuth()
  const [summary, setSummary] = useState<SellerAuctionSummary | null>(null)
  const [cataloguedHoldings, setCataloguedHoldings] = useState(0)
  const [featuredAuctions, setFeaturedAuctions] = useState<SellerAuction[]>([])
  const [upcomingAuctions, setUpcomingAuctions] = useState<SellerAuction[]>([])
  const [recentSales, setRecentSales] = useState<SellerAuction[]>([])
  useEffect(() => {
    let active = true
    Promise.all([
      sellerAuctionService.mySummary(),
      productService.myProducts({ page: 1, size: 1 }),
      sellerAuctionService.myAuctions({ tab: 'LIVE', page: 1, size: 100 }),
      sellerAuctionService.myAuctions({ tab: 'UPCOMING', page: 1, size: 100 }),
      sellerAuctionService.myAuctions({ tab: 'ENDED', page: 1, size: 100 }),
    ])
      .then(([auctionSummary, products, auctions, upcoming, ended]) => {
        if (!active) return
        setSummary(auctionSummary)
        setCataloguedHoldings(products.total)
        setUpcomingAuctions(upcoming.data)
        setRecentSales(ended.data
          .filter((auction) => auction.hammer_price != null)
          .sort((a, b) => new Date(b.end_time).getTime() - new Date(a.end_time).getTime())
          .slice(0, 4))
        const live = auctions.data.filter((auction) => auction.status === 'ACTIVE')
        const maxBids = Math.max(1, ...live.map((auction) => auction.bid_count))
        const maxValue = Math.max(1, ...live.map((auction) => auction.current_bid ?? auction.estimate_high ?? 0))
        setFeaturedAuctions(live
          .sort((a, b) => Math.max(b.bid_count / maxBids, (b.current_bid ?? b.estimate_high ?? 0) / maxValue)
            - Math.max(a.bid_count / maxBids, (a.current_bid ?? a.estimate_high ?? 0) / maxValue))
          .slice(0, 2))
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])

  const displayName = user!.user_name
  const highestBid = summary?.highest_live_bid == null
    ? '$0'
    : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(summary.highest_live_bid)

  return (
    <div className="min-h-screen bg-neutral-900">
      <Navbar />

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <div className="h-11 bg-stone-950" />
      <section className="bg-neutral-900 py-10 overflow-hidden">
        <div className="mx-auto w-full max-w-[1280px] px-16 flex flex-col gap-16">
          {/* Greeting row */}
          <div className="flex items-end justify-between">
            {/* Left: identity + greeting */}
            <div className="flex max-w-[768px] flex-col gap-2">
              <div className="flex items-center gap-4 pb-1">
                {/* Avatar with status dot */}
                <div className="relative">
                  <img
                    src={`https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&size=56&background=292524&color=e7e5e4&bold=true`}
                    alt={displayName}
                    className="size-14 rounded-xl object-cover shadow-xl shadow-[0px_0px_0px_2px_rgba(242,202,80,0.40)]"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-amber-300 shadow-[0px_0px_0px_2px_rgba(19,19,19,1)]" />
                </div>
                {/* Name + matricule + firm */}
                <div className="flex flex-col">
                  <div className="flex items-center gap-1">
                    <span className="font-display text-xl font-medium leading-8 tracking-tight text-stone-200">
                      {displayName}
                    </span>
                    <span className="text-xs font-normal leading-4 tracking-tight text-stone-400">
                      • Matricule #AV-8803
                    </span>
                  </div>
                  <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-amber-300">
                    CABINET PRIVÉ GENEVA • ACCOUNT REP: LAURENT DE MONTMIRAIL
                  </span>
                </div>
              </div>

              <h1 className="font-display text-4xl font-normal leading-[48px] text-stone-200">
                Welcome, Mr. {displayName.split(' ').at(-1) ?? displayName}.
              </h1>
              <p className="text-sm font-normal leading-5 tracking-tight text-stone-300">
                Live rooms in Geneva, London, and New York report active institutional interest. {summary?.live ?? 0} auctions are currently on
                <br />
                the rostrum.
              </p>
            </div>

            {/* Right: action buttons */}
            <div className="flex items-center gap-2">
              <Link to="/seller/auction/create" className="relative flex items-center gap-2 rounded-xs bg-amber-300 px-6 py-3 shadow-[0px_10px_15px_-3px_rgba(242,202,80,0.10)] transition hover:bg-amber-200">
                <Icon name="add_circle" className="text-sm text-yellow-950" />
                <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-yellow-950">
                  CONSIGN NEW LOT
                </span>
              </Link>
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
            <div className="flex h-full min-h-40 flex-col gap-1 rounded-xs bg-stone-900 px-6 pt-6 pb-6 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-300">CATALOGED HOLDINGS</span>
                <span className="size-3.5 rounded-sm bg-stone-300" />
              </div>
              <div className="text-3xl font-medium leading-9 font-display text-stone-200">{cataloguedHoldings} Lots</div>
              <div className="flex items-center gap-1.5 pt-1 pb-1">
                <span className="text-xs font-medium text-amber-300">{summary?.draft ?? 0} Draft</span>
                <span className="text-xs text-stone-400">•</span>
                <span className="text-xs text-stone-300">{summary?.upcoming ?? 0} Upcoming</span>
              </div>
              <div className="relative mt-auto h-1 w-full overflow-hidden rounded-xl bg-neutral-700">
                <div className="absolute left-0 top-0 h-1 rounded-xl bg-stone-300" style={{ width: cataloguedHoldings ? `${Math.min(100, (summary?.upcoming ?? 0) / cataloguedHoldings * 100)}%` : '0%' }} />
              </div>
            </div>
            <StatCard
              label="HIGHEST LIVE BID"
              value={highestBid}
              barWidth={summary?.highest_live_bid ? '65%' : '0%'}
              accent
            />
            <StatCard
              label="COMPLETED AUCTIONS TO DATE"
              value={`${summary?.ended ?? 0} Lots Completed`}
              barWidth={summary?.total ? `${Math.round((summary.ended / summary.total) * 100)}%` : '0%'}
              accent={false}
            />
          </div>
        </div>
      </section>

      {/* ── Live Auctions ──────────────────────────────────────────────── */}
      <section id="active-auctions" className="bg-stone-950 py-16">
        <div className="mx-auto w-full max-w-[1280px] px-16 flex flex-col gap-10">
          {/* Section header */}
          <div className="flex items-end justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1">
                <span className="size-2 animate-pulse rounded-full bg-amber-300" />
                <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-amber-300">
                  ROSTRUM LIVE FEED
                </span>
              </div>
              <h2 className="font-display text-4xl font-normal leading-[48px] text-stone-200">Your Active Auctions</h2>
              <p className="text-sm font-normal leading-5 tracking-tight text-stone-300">
                Live bids being entered in real time across Canton and transatlantic tele-bidding hubs.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-stone-300">
                SYNC FREQUENCY:
              </span>
              <div className="flex items-center gap-1 rounded-xs bg-stone-900 px-2 py-1">
                <span className="size-2 rounded-full bg-amber-300" />
                <span className="text-xs font-normal leading-4 tracking-tight text-amber-300">Real-Time WebSocket</span>
              </div>
            </div>
          </div>

          {/* Lot cards */}
          <div className="grid gap-10 lg:grid-cols-2">
            {featuredAuctions.map((auction) => {
              const amount = (value: number | null | undefined) => value == null
                ? '-'
                : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
              const currentBid = auction.current_bid ?? auction.starting_price ?? 0
              const nextMin = currentBid + (auction.bid_increment ?? 0)
              const latestBid = auction.bid_history?.at(-1)
              return <LiveLotCard
                key={auction.auction_id}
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
            })}
            {featuredAuctions.length === 0 && <p className="text-sm text-stone-400">No active auctions right now.</p>}
          </div>
        </div>
      </section>

      {/* ── Upcoming Consignments ──────────────────────────────────────── */}
      <section id="consignments" className="bg-neutral-900 py-16">
        <div className="mx-auto w-full max-w-[1280px] px-16 flex flex-col gap-10">
          <div className="flex items-end justify-between">
            <div className="flex flex-col gap-0.5 pt-1.5">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-stone-300">
                SCHEDULED CATALOGUES
              </span>
              <h2 className="font-display text-4xl font-normal leading-[48px] text-stone-200">
                Upcoming Consignments &amp; Cataloged Sales
              </h2>
              <p className="pt-0.5 text-sm font-normal leading-5 tracking-tight text-stone-300">
                Pending publication schedules, specialist appraisals, and print monograph inclusion.
              </p>
            </div>
            <button className="flex items-center gap-1.5 rounded-xs bg-zinc-800 px-4 py-2 transition hover:bg-zinc-700">
              <Icon name="filter_list" className="text-sm text-stone-200" />
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-stone-200">
                FILTER STATUS
              </span>
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {upcomingAuctions.map((auction) => <ConsignmentRow key={auction.auction_id} auction={auction} />)}
            {upcomingAuctions.length === 0 && <p className="rounded-xs bg-stone-900 p-6 text-sm text-stone-400">No upcoming auctions.</p>}
          </div>
        </div>
      </section>

      {/* ── Settlement Receipts ─────────────────────────────────────────── */}
      <section id="settlements" className="bg-neutral-900 pb-16">
        <div className="mx-auto w-full max-w-[1280px] px-16 flex flex-col gap-10">
          <div className="flex items-end justify-between">
            <div className="flex flex-col gap-0.5 pt-1.5">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-stone-300">
                FINANCIAL DISCRETION &amp; BANKING
              </span>
              <h2 className="font-display text-4xl font-normal leading-[48px] text-stone-200">
                Recently Sold Items
              </h2>
              <p className="pt-0.5 text-sm font-normal leading-5 tracking-tight text-stone-300">
                The latest items sold in your auctions.
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xs bg-stone-900 shadow-sm divide-y divide-neutral-700/50">
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(140px,1fr)_minmax(150px,1fr)_minmax(160px,1fr)] items-center gap-4 bg-stone-950 px-5 py-3 xl:grid">
              {['ITEM', 'HAMMER PRICE', 'SOLD ON', 'SETTLEMENT'].map((heading) => (
                <span key={heading} className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-400">{heading}</span>
              ))}
            </div>
            {recentSales.map((auction) => <SettlementRow key={auction.auction_id} auction={auction} />)}
            {recentSales.length === 0 && <p className="p-6 text-sm text-stone-400">No recently sold items.</p>}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}
