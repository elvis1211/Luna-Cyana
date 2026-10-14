import { useEffect, useState } from 'react'
import { useAuth } from '../state/authStore'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { Icon } from '../components/common/Icon'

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
    <div className="flex flex-1 flex-col gap-1 rounded-xs bg-stone-900 px-6 pt-6 pb-8 shadow-sm">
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
      <div className="relative h-1 overflow-hidden rounded-xl bg-neutral-700">
        <div className={`absolute left-0 top-0 h-1 rounded-xl ${accent ? 'bg-amber-300' : 'bg-stone-300'}`} style={{ width: barWidth }} />
      </div>
    </div>
  )
}

// ── Live lot card ────────────────────────────────────────────────────────────
function LiveLotCard({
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
  note,
}: {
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
  note: string
}) {
  const countdown = useCountdown(timerSeconds)
  return (
    <div className="flex flex-1 flex-col justify-between gap-16 overflow-hidden rounded-xs bg-stone-900 p-6 shadow-xl">
      <div className="flex items-start gap-6">
        {/* Image */}
        <div className="relative w-52 shrink-0 self-stretch overflow-hidden rounded-xs bg-stone-900">
          <img src={imageSrc} alt={title} className="h-full w-full object-cover" />
          {/* Live badge */}
          <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-xs bg-stone-950/90 px-2 py-1 backdrop-blur-[6px]">
            <span className="size-2 animate-pulse rounded-full bg-red-300" />
            <span className="text-[10px] font-semibold uppercase leading-5 tracking-wide text-amber-300">LIVE ROSTRUM</span>
          </div>
          {/* Timer */}
          <div className="absolute left-2 bottom-2 flex w-48 items-center justify-between rounded-xs bg-stone-950/90 px-2 py-1.5 backdrop-blur-[6px]">
            <span className="text-[10px] font-normal uppercase leading-5 tracking-tight text-stone-300">TIME LEFT</span>
            <span className="text-xs font-semibold leading-4 tracking-tight text-amber-300">{countdown}</span>
          </div>
        </div>

        {/* Details */}
        <div className="flex w-72 flex-1 flex-col justify-between self-stretch">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-stone-300">{lotLabel}</span>
              <span className="text-xs font-normal leading-4 tracking-tight text-amber-300">{bids} Bids</span>
            </div>
            <h3 className="font-display text-xl font-medium leading-8 tracking-tight text-stone-200">{title}</h3>
            <p className="text-xs leading-4 tracking-tight text-stone-300 line-clamp-2">{desc}</p>
          </div>

          {/* Bid block */}
          <div className="flex flex-col gap-1 rounded-xs bg-stone-900 px-4 pt-2 pb-4 mt-4">
            <div className="flex items-start justify-between">
              <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">
                CURRENT LEADING<br />BID
              </span>
              {reserveMet && (
                <span className="text-[10px] font-normal uppercase leading-5 tracking-tight text-amber-300">
                  RESERVE MET<br />({reserve})
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-medium leading-9 text-amber-300">{currentBid}</span>
              <span className="text-xs leading-4 tracking-tight text-stone-300">{estimate}</span>
            </div>
            <div className="flex items-center gap-1 pt-2">
              <Icon name="person" className="text-sm text-amber-300" />
              <span className="text-xs leading-5 tracking-tight text-stone-200">{lastBidder}</span>
              <span className="text-xs leading-5 tracking-tight text-stone-300">{lastBidNote}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-neutral-700/60 pt-4 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Icon name="arrow_forward" className="text-sm text-stone-400" />
          <span className="text-xs leading-4 tracking-tight text-stone-300">Next Minimum: {nextMin}</span>
        </div>
        <div className="flex items-center gap-1">
          {note && (
            <div className="flex items-center gap-1.5 text-xs text-stone-300">
              <Icon name="verified" className="text-sm text-stone-400" />
              <span>{note}</span>
            </div>
          )}
          <button className="ml-2 flex items-center gap-1.5 rounded-xs bg-zinc-800 px-4 py-2 text-xs font-semibold uppercase leading-4 tracking-wide text-stone-200 transition hover:bg-zinc-700">
            MANAGE AUCTION &amp; VIEW BID LOG
            <Icon name="chevron_right" className="text-sm" />
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Consignment row ──────────────────────────────────────────────────────────
function ConsignmentRow({
  category,
  ref: refCode,
  title,
  desc,
  session,
  date,
  estimate,
  reserve,
  statusLabel,
  statusColor,
  statusNote,
}: {
  category: string
  ref: string
  title: string
  desc: string
  session: string
  date: string
  estimate: string
  reserve: string
  statusLabel: string
  statusColor: 'amber' | 'neutral'
  statusNote: string
}) {
  return (
    <div className="flex items-center justify-between rounded-xs bg-stone-900 p-6 shadow-sm">
      {/* Thumbnail + info */}
      <div className="flex w-96 items-center gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-xs bg-zinc-800">
          <img src="https://placehold.co/80x80/292524/78716c" alt={title} className="h-full w-full object-cover" />
        </div>
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-semibold uppercase leading-5 tracking-tight text-amber-300">{category}</span>
            <span className="text-sm leading-5 text-stone-300">•</span>
            <span className="text-xs leading-5 tracking-tight text-stone-300">{refCode}</span>
          </div>
          <p className="font-display text-lg font-normal leading-6 tracking-tight text-stone-200">{title}</p>
          <p className="text-xs leading-4 tracking-tight text-stone-300">{desc}</p>
        </div>
      </div>

      {/* Session */}
      <div className="flex w-64 flex-col gap-0.5">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">ASSIGNED SESSION</span>
        <span className="text-sm font-medium leading-5 tracking-tight text-stone-200">{session}</span>
        <div className="flex items-center gap-1">
          <Icon name="schedule" className="text-xs text-amber-300" />
          <span className="text-xs leading-4 tracking-tight text-amber-300">{date}</span>
        </div>
      </div>

      {/* Estimate */}
      <div className="flex w-44 flex-col gap-0.5">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">CURATOR ESTIMATE</span>
        <span className="text-base font-medium leading-6 text-stone-200">{estimate}</span>
        <span className="text-xs leading-4 tracking-tight text-stone-300">{reserve}</span>
      </div>

      {/* Status */}
      <div className="flex w-44 items-center justify-end gap-4">
        <div className="flex flex-col items-end">
          <span
            className={`rounded-xs px-2 py-0.5 text-[10px] font-semibold uppercase leading-5 tracking-wide ${
              statusColor === 'amber'
                ? 'bg-amber-400/20 text-amber-300'
                : 'bg-neutral-700 text-stone-300'
            }`}
          >
            {statusLabel}
          </span>
          <span className="pt-1 text-xs leading-5 tracking-tight text-stone-300">{statusNote}</span>
        </div>
        <button className="flex items-center justify-center rounded-xs bg-zinc-800 p-2.5 transition hover:bg-zinc-700">
          <Icon name="open_in_new" className="text-sm text-stone-200" />
        </button>
      </div>
    </div>
  )
}

// ── Settlement row ───────────────────────────────────────────────────────────
function SettlementRow({
  icon,
  ref: refCode,
  title,
  salePrice,
  commission,
  net,
  settled,
  method,
}: {
  icon: string
  ref: string
  title: string
  salePrice: string
  commission: string
  net: string
  settled: string
  method: string
}) {
  return (
    <div className="flex items-center justify-between p-6">
      <div className="flex w-64 items-center gap-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xs bg-zinc-800">
          <Icon name={icon} className="text-sm text-amber-300" />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">LOT REF</span>
          <span className="text-sm font-medium leading-5 tracking-tight text-stone-200">{refCode}</span>
          <span className="text-xs leading-4 tracking-tight text-stone-400 truncate max-w-[160px]">{title}</span>
        </div>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">HAMMER PRICE</span>
        <span className="text-base font-medium leading-6 text-stone-200">{salePrice}</span>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">HOUSE COMMISSION</span>
        <span className="text-sm leading-5 tracking-tight text-stone-400">{commission}</span>
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">NET PROCEEDS</span>
        <span className="text-base font-semibold leading-6 text-amber-300">{net}</span>
      </div>
      <div className="flex flex-col gap-0.5 text-right">
        <span className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-300">SETTLED</span>
        <span className="text-xs leading-4 tracking-tight text-stone-300">{settled}</span>
        <span className="text-xs leading-4 tracking-tight text-stone-400">{method}</span>
      </div>
      <button className="flex items-center gap-1.5 rounded-xs bg-zinc-800 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-stone-200 transition hover:bg-zinc-700">
        <Icon name="download" className="text-sm" />
        PDF
      </button>
    </div>
  )
}

// ── Main page ────────────────────────────────────────────────────────────────
export function SellerDashboardPage() {
  const { user } = useAuth()

  const displayName = user!.user_name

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
                Live rooms in Geneva, London, and New York report active institutional interest. Six lots are currently on
                <br />
                the rostrum.
              </p>
            </div>

            {/* Right: action buttons */}
            <div className="flex items-center gap-2">
              <button className="relative flex items-center gap-2 rounded-xs bg-amber-300 px-6 py-3 shadow-[0px_10px_15px_-3px_rgba(242,202,80,0.10)] transition hover:bg-amber-200">
                <Icon name="add_circle" className="text-sm text-yellow-950" />
                <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-yellow-950">
                  CONSIGN NEW LOT
                </span>
              </button>
              <button className="flex items-center gap-2 rounded-xs bg-zinc-800 px-6 py-3 transition hover:bg-zinc-700">
                <Icon name="receipt_long" className="text-xs text-amber-300" />
                <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-stone-200">
                  SETTLEMENT STATEMENTS
                </span>
              </button>
            </div>
          </div>

          {/* Stat cards */}
          <div className="flex gap-4">
            <StatCard
              label="ACTIVE CONSIGNED AUCTIONS"
              value="6 Live Lots"
              barWidth="44%"
              accent={false}
            />
            <div className="flex-1 flex flex-col gap-1 rounded-xs bg-stone-900 px-6 pt-6 pb-8 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-300">CATALOGED HOLDINGS</span>
                <span className="size-3.5 rounded-sm bg-stone-300" />
              </div>
              <div className="text-3xl font-medium leading-9 font-display text-stone-200">24 Lots</div>
              <div className="flex items-center gap-1.5 pt-1 pb-1">
                <span className="text-xs font-medium text-amber-300">18 Verified</span>
                <span className="text-xs text-stone-400">•</span>
                <span className="text-xs text-stone-300">6 Pending Appraisal</span>
              </div>
              <div className="relative h-1 overflow-hidden rounded-xl bg-neutral-700">
                <div className="absolute left-0 top-0 h-1 w-44 rounded-xl bg-stone-300" />
              </div>
            </div>
            <StatCard
              label="REALIZED & IN-FLIGHT BIDS"
              value="$8,450,000"
              barWidth="65%"
              accent
            />
            <StatCard
              label="COMPLETED SALES TO DATE"
              value={`42 Lots\nCompleted`}
              barWidth="70%"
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
          <div className="flex gap-10">
            <LiveLotCard
              lotLabel="LOT 18 • GENEVA MARQUEE"
              title='1971 Rolex Cosmograph Daytona Ref. 6263 "Big Red"'
              desc="Exceptional stainless steel manual-wind chronograph with rare floating Big Red…"
              bids={34}
              currentBid="$410,000"
              estimate="Est. $320,000 - $450,000"
              reserve="$350K"
              reserveMet
              lastBidder="Zurich Private Client"
              lastBidNote="advanced the bid 4 mins ago"
              imageSrc="https://placehold.co/212x348/1c1917/44403c"
              timerSeconds={6138}
              nextMin="$425,000 USD"
              note=""
            />
            <LiveLotCard
              lotLabel="LOT 44 • MODERN EVENING"
              title="Post-War Bronze Sculpture by Alberto Giacometti Atelier"
              desc="Conceived circa 1954, cast in bronze with brown-greenish patina. Inscribed with foundry stamp."
              bids={19}
              currentBid="$1,920,000"
              estimate="Est. $1,400,000 - $2,200,000"
              reserve="$1.5M"
              reserveMet
              lastBidder="Floor Paddle #108 (Geneva)"
              lastBidNote="outbid Telephone 42"
              imageSrc="https://placehold.co/212x384/1c1917/44403c"
              timerSeconds={15522}
              nextMin="$1,950,000 USD"
              note="Comité Giacometti Certificate Authenticated"
            />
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
            <ConsignmentRow
              category="HIGH JEWELRY"
              ref="Ref. CJ-1928-EM"
              title="Cartier Art Déco Emerald & Platinum Brooch, c. 1928"
              desc="Origin: Provenance Baroness de Rothschild Collection"
              session="Geneva Marquee Jewelry"
              date="Oct 28, 2025 • 18:00 CET"
              estimate="$350,000 - $480,000"
              reserve="Reserve: $320,000"
              statusLabel="CATALOG PROOF APPROVED"
              statusColor="amber"
              statusNote="Printed Vol. II, Page 84"
            />
            <ConsignmentRow
              category="POST-WAR & CONTEMPORARY"
              ref="Ref. JMB-1982-WP"
              title="Basquiat Works on Paper, 1982"
              desc="Oilstick and acrylic on paper, signed and titled verso"
              session="Contemporary Evening Sale"
              date="Nov 04, 2025 • 19:30 EST (New York)"
              estimate="$1,200,000 - $1,800,000"
              reserve="Guaranteed Lot"
              statusLabel="SPECIALIST AUTHENTICATED"
              statusColor="neutral"
              statusNote="Condition Report Ready"
            />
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
                Recent Settlement Receipts
              </h2>
              <p className="pt-0.5 text-sm font-normal leading-5 tracking-tight text-stone-300">
                Disbursed proceeds, canton tax certificates, and escrow release slips.
              </p>
            </div>
            <button className="flex items-center gap-1.5 rounded-xs bg-stone-900 px-4 py-2 transition hover:bg-stone-800">
              <Icon name="picture_as_pdf" className="text-sm text-amber-300" />
              <span className="text-xs font-semibold uppercase leading-4 tracking-wide text-stone-200">
                CONSOLIDATED 2024-2025 TAX DOSSIER (PDF)
              </span>
            </button>
          </div>

          {/* Table */}
          <div className="overflow-hidden rounded-xs bg-stone-900 shadow-sm divide-y divide-neutral-700/50">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-3 bg-stone-950">
              {['LOT / REF', 'HAMMER PRICE', 'HOUSE COMMISSION', 'NET PROCEEDS', 'SETTLED', ''].map((h) => (
                <span key={h} className="text-xs font-semibold uppercase leading-4 tracking-wider text-stone-400 w-44 first:w-64">
                  {h}
                </span>
              ))}
            </div>
            <SettlementRow
              icon="watch"
              ref="LOT 12 • REF 6239"
              title='Rolex Daytona "Paul Newman"'
              salePrice="$1,250,000"
              commission="12.5% — $156,250"
              net="$1,093,750"
              settled="Sep 22, 2025"
              method="SWIFT CHF Transfer"
            />
            <SettlementRow
              icon="diamond"
              ref="LOT 07 • GEM-4491"
              title="12.4ct Kashmir Sapphire Ring"
              salePrice="$2,100,000"
              commission="12.5% — $262,500"
              net="$1,837,500"
              settled="Aug 14, 2025"
              method="Escrow Geneva Bank"
            />
            <SettlementRow
              icon="palette"
              ref="LOT 33 • ART-7721"
              title="Gerhard Richter Abstraktes Bild"
              salePrice="$3,200,000"
              commission="10% — $320,000"
              net="$2,880,000"
              settled="Jul 30, 2025"
              method="SEPA EUR Transfer"
            />
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}
