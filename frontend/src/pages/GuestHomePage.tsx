import { Link } from 'react-router-dom'
import { GuestNavbar } from '../components/layout/GuestNavbar'
import { Icon } from '../components/common/Icon'
import { Lantern } from '../components/common/Lantern'
import atlanticImg from '../assets/guest/atlantic-swiss-at-52780.jpg'
import diamondImg from '../assets/guest/diamond-ring.jpg'
import birkinImg from '../assets/guest/hermes-himalaya-birkin.jpg'
import thorImg from '../assets/guest/thor-mjolnir.jpg'

const SHOWCASE_LOTS = [
  {
    lot: 'Lot 012 • Geneva',
    category: 'Horology • Limited Edition',
    name: 'Atlantic Swiss AT-52780.41.61 Limited',
    desc: 'Swiss Made automatic open-heart chronometer with black alligator leather strap, limited archival edition.',
    img: atlanticImg,
  },
  {
    lot: 'Lot 029 • Zurich',
    category: 'High Jewelry • Solitaire',
    name: 'Diamond Ring',
    desc: 'Exceptional oval-cut solitaire diamond set in bespoke wave-form 18k yellow gold sculpted band.',
    img: diamondImg,
  },
  {
    lot: 'Lot 054 • Paris',
    category: 'Leather Goods & Accessories',
    name: 'Hermès Himalaya Crocodile Birkin',
    desc: 'Rare Niloticus Crocodile Himalaya Birkin with palladium hardware, pristine custodial provenance.',
    img: birkinImg,
  },
  {
    lot: 'Lot 088 • London',
    category: 'Art & Sculpture • Collectible',
    name: 'Thor Mjolnir',
    desc: "Masterpiece collectible recreation of Thor's Mjolnir hammer in polished aerospace-grade alloy with engraved inscription and custom stone plinth.",
    img: thorImg,
  },
]

const PILLARS = [
  {
    no: '01',
    title: 'Curated Provenance & Scientific Authentication',
    body: 'Every lot admitted to NEXUS undergoes exhaustive multi-spectral forensics, archival chain-of-title verification, and independent scholarly appraisal. Buyers acquire with unassailable restitution guarantees backed by Tier-1 underwriting.',
  },
  {
    no: '02',
    title: 'Sovereign Escrow & Swiss Custody',
    body: 'Financial settlements are protected through FINMA-regulated Swiss escrow facilities in Zurich and Geneva. Consignments remain secured in bonded climate-controlled freeport vaults with private viewing chambers prior to armored logistics.',
  },
  {
    no: '03',
    title: 'Confidential Saleroom Execution',
    body: 'Participants engage anonymously through encrypted floor paddles, dedicated private telephone liaisons, or institutional order execution. Bidding telemetry and collector identities remain permanently sealed from public records.',
  },
]

/** Dây đèn treo chéo góc trên phải của hero, các đèn cao thấp theo độ võng của dây */
const LANTERNS = [
  { x: 6, y: 16, h: 54 },
  { x: 22, y: 34, h: 66 },
  { x: 39, y: 42, h: 58 },
  { x: 56, y: 36, h: 72 },
  { x: 73, y: 20, h: 56 },
  { x: 89, y: 4, h: 64 },
]

/** Trang chủ dành cho khách (chưa đăng nhập) — hiển thị tại "/" thay vì ép sang /login. */
export function GuestHomePage() {
  return (
    <div className="min-h-screen font-sans text-base text-stone-200 antialiased">
      <GuestNavbar />

      <main className="w-full">
        {/* HERO: tiêu đề cọ bên trái, gian trưng bày lot dưới dây đèn bên phải */}
        <section className="relative w-full overflow-hidden px-5 pb-10 pt-10 md:px-10 lg:pb-24 lg:pt-14">
          <div className="pointer-events-none absolute right-0 top-0 hidden h-44 w-[52%] lg:block" aria-hidden="true">
            <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="absolute inset-0 size-full text-stone-600">
              <path d="M0 4 Q 42 30 100 0" fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            </svg>
            {LANTERNS.map((l) => (
              <div key={l.x} className="absolute" style={{ left: `${l.x}%`, top: `${l.y - 8}%`, height: l.h }}>
                <div className="nx-lantern-glow absolute left-1/2 top-1/2 size-32 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(232_169_46/0.42),transparent_68%)]" />
                <Lantern lit className="relative h-full w-auto text-amber-500" />
              </div>
            ))}
          </div>

          <div className="relative mx-auto grid max-w-[1440px] items-center gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="relative z-10 flex flex-col items-start">
              <span className="nx-tag mb-6">Auction Platform for Verified Buyers</span>
              <h1 className="nx-dry text-[clamp(3rem,6.2vw,6rem)] leading-[0.98]">
                The Saleroom for the World’s <span className="text-amber-300">Discerning Collectors.</span>
              </h1>
              <span className="nx-stroke mb-7 mt-5 w-full max-w-2xl" aria-hidden="true" />
              <p className="mb-4 max-w-2xl font-hand text-xl leading-snug text-stone-100 sm:text-2xl">
                A dedicated saleroom curated for verified collectors and institutions to acquire certified timepieces,
                Post-War Art, Rare Gems, and Historic Automobilia.
              </p>
              <p className="mb-8 text-sm text-stone-400">Geneva Saleroom • London Bond St • Zurich Vaults • New York</p>
              <div className="flex flex-wrap items-center gap-4">
                <Link to="/register" className="nx-gold inline-flex items-center gap-2 px-7 py-3 !text-xl">
                  <Lantern className="h-7 w-auto" />
                  Register
                </Link>
                <Link to="/login" className="nx-ghost inline-flex items-center gap-2 px-7 py-3 !text-xl">
                  <Icon name="gavel" className="text-xl text-amber-300" />
                  Sign In
                </Link>
              </div>
            </div>

            {/* Gian trưng bày */}
            <figure className="relative mx-auto w-full max-w-xl lg:mt-28">
              <div className="absolute -inset-10 bg-[radial-gradient(closest-side,rgb(232_169_46/0.24),transparent)]" aria-hidden="true" />
              <div className="relative rotate-[0.6deg] border-[6px] border-amber-950 shadow-[0_24px_50px_rgb(2_4_10/0.8)] outline outline-1 outline-amber-300/40">
                <img src={birkinImg} alt="Hermès Himalaya Crocodile Birkin" className="aspect-[5/4] w-full object-cover sepia-[.2] brightness-[.8]" />
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_25%,transparent_30%,rgb(7_13_26/0.7)_100%)]" />
              </div>
              <figcaption className="nx-paper absolute -bottom-8 -left-3 w-56 -rotate-2 px-4 py-3 sm:-left-8 sm:w-64">
                <span className="block font-hand text-base leading-tight">Lot 054 • Paris</span>
                <span className="block font-display text-lg font-semibold leading-tight">Hermès Himalaya Crocodile Birkin</span>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* SHOWCASE: vé giấy da của từng lot */}
        <section className="w-full px-5 pb-20 pt-14 md:px-10 lg:pt-4">
          <div className="mx-auto max-w-[1440px]">
            <div className="mb-10 flex flex-col justify-between gap-3 md:flex-row md:items-end">
              <div className="flex flex-col items-start gap-3">
                <span className="nx-tag nx-tag-rust">Curated Spring Exhibition</span>
                <h2 className="font-display text-4xl text-stone-100 md:text-5xl">Iconic Consignments on View</h2>
              </div>
              <div className="font-hand text-lg text-stone-400">Private Saleroom Catalogue 2026</div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {SHOWCASE_LOTS.map((item) => (
                <article key={item.lot} className="group flex h-full flex-col">
                  <div className="nx-paper flex min-h-52 flex-col px-5 pb-4 pt-5">
                    <span className="mb-1 font-hand text-base leading-tight text-(--nx-primary)">{item.category}</span>
                    <h3 className="mb-2 font-display text-xl font-semibold leading-snug">{item.name}</h3>
                    <p className="line-clamp-3 text-xs leading-relaxed text-(--nx-text-muted)">{item.desc}</p>
                  </div>
                  <div className="relative aspect-4/3 w-full overflow-hidden bg-neutral-900">
                    <img
                      src={item.img}
                      alt={item.name}
                      loading="lazy"
                      className="size-full object-cover sepia-[.15] brightness-[.88] transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-black/20" />
                    <span className="nx-tag nx-tag-ink absolute left-3 top-3">{item.lot}</span>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-x border-b border-amber-300/20 bg-stone-950/80 px-4 py-3">
                    <span className="text-xs text-stone-400">Acquisition Status</span>
                    <span className="flex items-center gap-1.5 font-hand text-base text-amber-200">
                      <Lantern className="h-5 w-auto" />
                      Discoverable via Saleroom
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* PILLARS: ba tấm biển bên cạnh tiêu đề dính */}
        <section className="w-full px-5 py-20 md:px-10">
          <div className="mx-auto grid max-w-[1440px] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
            <div className="flex flex-col items-start gap-4 lg:sticky lg:top-28 lg:self-start">
              <span className="nx-tag">Buyer Protections &amp; Saleroom Protocols</span>
              <h2 className="font-display text-4xl text-stone-100 md:text-5xl">
                Institutional Rigor Built for Discreet Acquisition
              </h2>
              <span className="nx-stroke w-40" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-5">
              {PILLARS.map((p) => (
                <div key={p.no} className="nx-plate grid gap-3 p-6 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:p-8">
                  <div className="font-brush text-4xl leading-none text-amber-300">{p.no}</div>
                  <div>
                    <h3 className="mb-2 font-display text-2xl font-semibold leading-snug text-stone-100">{p.title}</h3>
                    <p className="max-w-[68ch] text-sm leading-relaxed text-stone-300">{p.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CLOSING NOTE */}
        <section className="relative w-full overflow-hidden px-5 py-24 md:px-10">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgb(232_169_46/0.14),transparent_62%)]" aria-hidden="true" />
          <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
            <Lantern lit className="mb-5 h-20 w-auto text-amber-500" />
            <span className="mb-4 font-hand text-xl text-amber-200">Private Treaty &amp; Curated Salerooms</span>
            <h3 className="mb-6 font-brush text-4xl leading-tight text-stone-100 sm:text-5xl">
              “True stewardship requires both flawless attribution and absolute discretion.”
            </h3>
            <p className="mb-8 max-w-2xl text-sm leading-relaxed text-stone-300 sm:text-base">
              NEXUS serves collectors whose acquisitions require absolute confidentiality. Membership and saleroom
              bidding accreditation are processed by private application through our Geneva, London, Zurich, and New
              York desks.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-hand text-lg text-stone-200">
              <span>Geneva Freeports</span>
              <span className="text-amber-500" aria-hidden="true">•</span>
              <span>London New Bond</span>
              <span className="text-amber-500" aria-hidden="true">•</span>
              <span>Zurich Bahnhofstrasse</span>
              <span className="text-amber-500" aria-hidden="true">•</span>
              <span>New York Madison</span>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="w-full border-t border-amber-300/15 bg-black/50 text-stone-400">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-6 px-5 py-10 md:flex-row md:px-10">
          <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:gap-6 sm:text-left">
            <span className="font-brush text-2xl text-amber-300">Nexus Auctions</span>
            <span className="text-xs">GENEVA • LONDON • ZURICH • NEW YORK</span>
          </div>
          <div className="flex items-center gap-6 text-xs">
            <span>© 2026 NEXUS Auctions AG</span>
            <span className="hidden text-stone-600 sm:inline" aria-hidden="true">|</span>
            <span>All Rights Reserved</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
