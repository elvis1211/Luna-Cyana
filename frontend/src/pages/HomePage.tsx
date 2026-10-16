import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Icon } from '../components/common/Icon'
import { Eyebrow } from '../components/common/Eyebrow'
import { Alert } from '../components/common/Alert'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { FeaturedAuction } from '../components/auction/FeaturedAuction'
import { SessionCard } from '../components/auction/SessionCard'
import { auctionService } from '../services/auctionService'
import { productService } from '../services/productService'
import { getErrorMessage } from '../services/apiError'
import type { AuctionDetail, AuctionCardData } from '../types/auction'
import type { Product } from '../types/product'

interface HomeData {
  featured: { auction: AuctionDetail; product?: Product } | null
  sessions: AuctionCardData[]
}

// Chưa có API "kết quả đã bán" -> dữ liệu mẫu tĩnh (giữ nguyên theo thiết kế)
const REALIZED_SAMPLES = [
  { dept: 'HAUTE HORLOGERIE • LOT 114', name: 'Patek Philippe Ref. 2499 First Series', desc: 'Perpetual calendar chronograph, manufactured 1951.', sold: 'Oct 18, 2024', price: '$2,150,000 USD' },
  { dept: 'POST-WAR ART • LOT 088', name: 'Yves Klein, Anthropométrie', desc: 'Pure pigment and synthetic resin on paper laid down on canvas, 1960.', sold: 'Nov 14, 2024', price: '$4,800,000 USD' },
  { dept: 'RARE GEMS • LOT 029', name: '14.22ct Fancy Vivid Blue Diamond Ring', desc: 'Type IIb internally flawless ocean blue diamond accompanied by GIA report.', sold: 'Dec 04, 2024', price: '$7,250,000 USD' },
  { dept: 'CLASSICAL ANTIQUITIES • LOT 063', name: 'Roman Imperial Marble Torso', desc: '1st Century AD, carved Parian marble representing Dionysus.', sold: 'Jan 19, 2025', price: '$620,000 USD' },
]

type SessionFilter = 'ALL' | 'LIVE' | 'UPCOMING'

export function HomePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<HomeData | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<SessionFilter>('ALL')

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const [al, pl] = await Promise.allSettled([
          auctionService.list({ page: 1, page_size: 7 }),
          productService.list({ page: 1, size: 50 }),
        ])
        if (al.status === 'rejected') throw al.reason
        const products = new Map((pl.status === 'fulfilled' ? pl.value.items : []).map((p) => [p.productId, p]))
        const items = al.value.items
        const first = items.find((a) => a.status === 'ACTIVE') ?? items[0]
        let featured: HomeData['featured'] = null
        if (first) {
          const detail = await auctionService.detail(first.auction_id)
          featured = { auction: detail, product: products.get(detail.product_id) }
        }
        const sessions = items
          .filter((a) => a.auction_id !== first?.auction_id)
          .map((a) => ({ auction: a, product: products.get(a.product_id) }))
        if (alive) setData({ featured, sessions })
      } catch (err) {
        if (alive) setError(getErrorMessage(err))
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [])

  // Cuộn tới anchor (#sessions...) sau khi nội dung đã render
  useEffect(() => {
    if (data && window.location.hash) document.querySelector(window.location.hash)?.scrollIntoView()
  }, [data])

  // Khách -> sang Login (nhớ trang đích). Đã đăng nhập -> vào phòng đấu giá.
  const goAuction = (auctionId: string) => {
    const target = `/auction/${auctionId}`
    if (user) navigate(target)
    else navigate('/login', { state: { from: target } })
  }

  const liveCount = data?.sessions.filter((s) => s.auction.status === 'ACTIVE').length ?? 0
  const upcomingCount = data?.sessions.filter((s) => s.auction.status === 'SCHEDULED').length ?? 0
  const visible = (data?.sessions ?? []).filter((s) =>
    filter === 'ALL' ? true : filter === 'LIVE' ? s.auction.status === 'ACTIVE' : s.auction.status === 'SCHEDULED',
  )
  const tab = (key: SessionFilter, label: string) => (
    <button
      key={key}
      onClick={() => setFilter(key)}
      className={`rounded-xs px-4 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${filter === key ? 'bg-amber-400 text-yellow-900' : 'text-stone-300 hover:text-amber-300'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="min-h-screen bg-neutral-900">
      <Navbar />
      <div className="relative flex flex-col gap-10 overflow-hidden py-10">
        <div className="pointer-events-none absolute left-1/2 top-[-160px] h-96 w-[1000px] -translate-x-1/2 rounded-xl bg-linear-to-b from-amber-300/10 via-amber-300/5 to-amber-300/0 blur-3xl" />

        {user && (
          <div className="relative mx-auto flex w-full max-w-6xl items-center justify-between rounded-lg border border-white/5 bg-stone-900/60 px-6 py-3.5 backdrop-blur-sm sm:px-8">
            <div className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-full bg-amber-300/10 text-amber-300">
                <Icon name="person" className="text-lg" />
              </span>
              <div>
                <span className="text-xs text-stone-400">Signed in as </span>
                <span className="text-xs font-semibold text-stone-200">{user.user_name}</span>
                <span className="ml-2 hidden font-mono-code text-[11px] text-amber-300/80 sm:inline">({user.user_mail})</span>
              </div>
            </div>
            <Link
              to="/buyer/profile"
              className="flex items-center gap-1.5 font-mono-code text-xs font-semibold uppercase tracking-wider text-amber-300 transition hover:text-amber-200 hover:underline"
            >
              <span>My Profile</span>
              <Icon name="arrow_forward" className="text-sm" />
            </Link>
          </div>
        )}

        {!data && !error && <p className="relative py-24 text-center text-sm text-stone-300">Loading auctions…</p>}
        {error && (
          <div className="relative mx-auto w-full max-w-6xl px-6">
            <Alert>Live sessions are unavailable right now. {error}</Alert>
          </div>
        )}
        {data?.featured && (
          <FeaturedAuction data={data.featured} onJoin={() => goAuction(data.featured!.auction.auction_id)} />
        )}

        {data && (
          <section id="sessions" className="relative mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-6 lg:px-16">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="flex flex-col gap-1">
                <Eyebrow>SALEROOM CALENDAR</Eyebrow>
                <h2 className="font-display text-4xl font-normal leading-12 text-stone-200">Curated Auction Sessions</h2>
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-xs bg-stone-900 p-1">
                {tab('ALL', 'ALL SESSIONS')}
                {tab('LIVE', `LIVE NOW (${liveCount})`)}
                {tab('UPCOMING', `UPCOMING (${upcomingCount})`)}
              </div>
            </div>
            {visible.length === 0 ? (
              <p className="py-10 text-center text-sm text-stone-300">No sessions to show.</p>
            ) : (
              <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-3">
                {visible.map((s, i) => (
                  <SessionCard key={s.auction.auction_id} item={s} index={i} onEnter={() => goAuction(s.auction.auction_id)} />
                ))}
              </div>
            )}
          </section>
        )}

        <section id="results" className="relative mx-auto flex w-full max-w-6xl flex-col gap-10 overflow-hidden rounded-lg bg-stone-950 p-6 shadow-xl sm:p-10">
          <div className="flex flex-col gap-1">
            <Eyebrow>RECENT HAMMER RESULTS • ARCHIVE</Eyebrow>
            <h2 className="font-display text-4xl font-normal leading-12 text-stone-200">Recently Realized Sales &amp; Provenance</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {REALIZED_SAMPLES.map((r) => (
              <article key={r.name} className="flex flex-col justify-between gap-3.5 rounded-xs bg-stone-900 p-4">
                <div className="flex flex-col gap-1">
                  <div className="relative h-44 overflow-hidden rounded-xs bg-linear-to-br from-stone-800 to-stone-950">
                    <span className="absolute left-2 top-2 rounded-xs border border-amber-300/30 bg-stone-950/90 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-300">
                      SOLD • HAMMER REALIZED
                    </span>
                  </div>
                  <div className="pt-3 text-xs font-semibold uppercase tracking-wider text-amber-300">{r.dept}</div>
                  <h3 className="font-display text-xl font-medium leading-8 text-stone-200">{r.name}</h3>
                  <p className="text-xs leading-4 text-stone-300">{r.desc}</p>
                </div>
                <div className="border-t border-zinc-800/60 pt-4">
                  <div className="flex items-center justify-between text-xs text-stone-300">
                    <span className="font-semibold uppercase tracking-wider">HAMMER PRICE</span>
                    <span className="flex items-center gap-1">
                      <Icon name="event_available" className="text-sm text-amber-300" /> {r.sold}
                    </span>
                  </div>
                  <div className="text-base font-semibold text-amber-300">{r.price}</div>
                </div>
              </article>
            ))}
          </div>
          <p className="flex items-center gap-2 border-t border-zinc-800/60 pt-6 text-xs text-stone-300">
            <Icon name="verified" className="text-sm text-amber-300" />
            All realized prices include buyer&apos;s premium and verified Swiss escrow settlement.
          </p>
        </section>
      </div>
      <Footer />
    </div>
  )
}
