import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../state/authStore'
import { Icon } from '../components/common/Icon'
import { ProductImage } from '../components/common/ProductImage'
import { Eyebrow } from '../components/common/Eyebrow'
import { Alert } from '../components/common/Alert'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { FeaturedAuction, type FeaturedItem } from '../components/auction/FeaturedAuction'
import { SessionCard } from '../components/auction/SessionCard'
import { auctionService } from '../services/auctionService'
import { liveAuctionService } from '../services/liveAuctionService'
import { getErrorMessage } from '../services/apiError'
import { formatAddedDate, formatVnd } from '../utils/format'
import type { RecentResultItem } from '../types/auction'
import type { LiveAuctionItem } from '../types/liveAuction'

interface HomeData {
  /** Các lot đang ACTIVE có giá bid cao nhất (carousel), giảm dần theo giá */
  featured: FeaturedItem[]
  sessions: LiveAuctionItem[]
}

/** Số thẻ tối đa ở khối Curated Auction Sessions */
const MAX_SESSIONS = 6

/** Số sản phẩm ở carousel Featured (giá bid cao nhất) */
const FEATURED_COUNT = 5

/** Số lot ở khối Recently Realized Sales */
const RECENT_RESULTS_LIMIT = 4

type SessionFilter = 'ALL' | 'LIVE' | 'UPCOMING'

export function HomePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<HomeData | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<SessionFilter>('ALL')
  const [results, setResults] = useState<RecentResultItem[] | null>(null)

  // Khối Recently Realized Sales tải riêng: lỗi chỉ làm khối này trống, không chặn Featured/Sessions
  useEffect(() => {
    let alive = true
    auctionService
      .recentResults(RECENT_RESULTS_LIMIT)
      .then((r) => alive && setResults(r.items))
      .catch(() => alive && setResults([]))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        // auction_list đã kèm tên/ảnh sản phẩm; chỉ giữ phiên đang chạy hoặc sắp mở (sort mặc định: ACTIVE trước)
        // Song song: top 5 lot đang live có giá cao nhất cho carousel Featured
        const [res, top] = await Promise.all([
          liveAuctionService.list({ page: 1, page_size: 12 }),
          liveAuctionService.list({ tab: 'LIVE_NOW', sort: 'PRICE_DESC', page: 1, page_size: FEATURED_COUNT }),
        ])
        const lots = res.items.filter((a) => a.status === 'ACTIVE' || a.status === 'SCHEDULED')
        let picks = top.items.filter((a) => a.status === 'ACTIVE').slice(0, FEATURED_COUNT)
        // Không có lot nào đang live -> quay về hành vi cũ: lot đầu tiên (sắp mở)
        if (picks.length === 0 && lots[0]) picks = [lots[0]]

        const details = await Promise.allSettled(picks.map((p) => auctionService.detail(p.auction_id)))
        const featured: FeaturedItem[] = []
        details.forEach((d, i) => {
          if (d.status === 'fulfilled') featured.push({ auction: d.value, lot: picks[i] })
        })
        if (picks.length > 0 && featured.length === 0) throw (details[0] as PromiseRejectedResult).reason

        const featuredIds = new Set(featured.map((f) => f.lot.auction_id))
        const sessions = lots.filter((a) => !featuredIds.has(a.auction_id)).slice(0, MAX_SESSIONS)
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

  const liveCount = data?.sessions.filter((s) => s.status === 'ACTIVE').length ?? 0
  const upcomingCount = data?.sessions.filter((s) => s.status === 'SCHEDULED').length ?? 0
  const visible = (data?.sessions ?? []).filter((s) =>
    filter === 'ALL' ? true : filter === 'LIVE' ? s.status === 'ACTIVE' : s.status === 'SCHEDULED',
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
        {data && data.featured.length > 0 && <FeaturedAuction items={data.featured} onJoin={goAuction} />}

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
                  <SessionCard key={s.auction_id} item={s} index={i} onEnter={() => goAuction(s.auction_id)} />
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
          {results === null ? (
            <p className="py-10 text-center text-sm text-stone-300">Loading realized sales…</p>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-sm text-stone-300">No realized sales yet.</p>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {results.map((r) => (
                <article key={r.auction_id} className="flex flex-col justify-between gap-3.5 rounded-xs bg-stone-900 p-4">
                  <div className="flex flex-col gap-1">
                    <div className="relative h-44 overflow-hidden rounded-xs bg-linear-to-br from-stone-800 to-stone-950">
                      <ProductImage src={r.image_url} alt={r.product_name} />
                      <span className="absolute left-2 top-2 rounded-xs border border-amber-300/30 bg-stone-950/90 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-300">
                        SOLD • HAMMER REALIZED
                      </span>
                    </div>
                    <div className="pt-3 text-xs font-semibold uppercase tracking-wider text-amber-300">
                      {r.category_name} • LOT {r.lot_number}
                    </div>
                    <h3 className="line-clamp-2 font-display text-xl font-medium leading-8 text-stone-200">{r.product_name}</h3>
                    {r.description && <p className="line-clamp-2 text-xs leading-4 text-stone-300">{r.description}</p>}
                  </div>
                  <div className="border-t border-zinc-800/60 pt-4">
                    <div className="flex items-center justify-between text-xs text-stone-300">
                      <span className="font-semibold uppercase tracking-wider">HAMMER PRICE</span>
                      <span className="flex items-center gap-1">
                        <Icon name="event_available" className="text-sm text-amber-300" /> Sold: {formatAddedDate(r.sold_at)}
                      </span>
                    </div>
                    <div className="text-base font-semibold text-amber-300">{formatVnd(r.hammer_price)}</div>
                  </div>
                </article>
              ))}
            </div>
          )}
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
