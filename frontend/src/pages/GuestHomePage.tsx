import { GuestNavbar } from '../components/layout/GuestNavbar'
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

/** Trang chủ dành cho khách (chưa đăng nhập) — hiển thị tại "/" thay vì ép sang /login. */
export function GuestHomePage() {
  return (
    <div className="min-h-screen bg-neutral-950 font-['Inter',sans-serif] text-base text-stone-200 antialiased selection:bg-amber-300/30 selection:text-amber-300">
      <GuestNavbar />

      <main className="w-full bg-neutral-950">
        {/* HERO */}
        <section className="relative w-full overflow-hidden bg-neutral-950 px-5 pb-24 pt-20 md:px-10 md:pb-32 md:pt-28">
          <div className="mx-auto flex max-w-5xl flex-col items-center text-center">
            <div className="mb-8 inline-flex items-center gap-2">
              <span className="inline-block size-1.5 rounded-full bg-amber-300" />
              <span className="text-xs font-medium uppercase tracking-[0.3em] text-amber-200">
                Auction Platform for Verified Buyers
              </span>
              <span className="inline-block size-1.5 rounded-full bg-amber-300" />
            </div>
            <h1 className="mb-8 font-display text-3xl font-medium leading-[1.18] tracking-tight sm:text-5xl lg:text-6xl">
              The Saleroom for the World’s Discerning Collectors.
            </h1>
            <div className="mb-8 h-px w-16 bg-linear-to-r from-transparent via-amber-300/60 to-transparent" />
            <p className="mb-6 max-w-3xl text-base font-light leading-relaxed text-stone-300 sm:text-lg md:text-xl">
              A dedicated saleroom curated for verified collectors and institutions to acquire certified timepieces,
              Post-War Art, Rare Gems, and Historic Automobilia.
            </p>
            <p className="text-xs font-light uppercase tracking-wider text-stone-500 sm:text-sm">
              Geneva Saleroom • London Bond St • Zurich Vaults • New York
            </p>
          </div>
        </section>

        {/* SHOWCASE GRID */}
        <section className="w-full border-y border-stone-700/30 bg-black px-5 py-20 md:px-10">
          <div className="mx-auto max-w-7xl">
            <div className="mb-16 flex flex-col justify-between gap-4 border-b border-stone-700/20 pb-6 md:flex-row md:items-end">
              <div>
                <span className="mb-2 block text-xs font-medium uppercase tracking-[0.25em] text-amber-300">
                  Curated Spring Exhibition
                </span>
                <h2 className="font-display text-2xl font-normal sm:text-3xl md:text-4xl">
                  Iconic Consignments on View
                </h2>
              </div>
              <div className="text-xs uppercase tracking-widest text-stone-500">Private Saleroom Catalogue 2026</div>
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
              {SHOWCASE_LOTS.map((item) => (
                <article key={item.lot} className="group flex h-full flex-col">
                  <div className="relative mb-5 aspect-4/5 w-full overflow-hidden rounded-sm bg-neutral-900">
                    <img
                      src={item.img}
                      alt={item.name}
                      loading="lazy"
                      className="size-full object-cover grayscale-[20%] transition-all duration-700 ease-out group-hover:scale-105 group-hover:grayscale-0"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-transparent opacity-60" />
                    <div className="absolute left-3 top-3 bg-black/60 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-stone-200/80 backdrop-blur-sm">
                      {item.lot}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col">
                    <span className="mb-1 text-xs uppercase tracking-[0.18em] text-amber-200/90">{item.category}</span>
                    <h3 className="mb-1 font-display text-lg font-medium">{item.name}</h3>
                    <p className="mb-4 line-clamp-2 text-xs leading-relaxed text-stone-500">{item.desc}</p>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-stone-700/30 pt-3">
                      <span className="text-[10px] uppercase tracking-[0.2em] text-stone-500">Acquisition Status</span>
                      <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-amber-200">
                        <span className="inline-block size-1.5 rounded-full bg-amber-300" />
                        Discoverable via Saleroom
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* PILLARS */}
        <section className="w-full bg-neutral-950 px-5 py-24 md:px-10">
          <div className="mx-auto max-w-7xl">
            <div className="mx-auto mb-20 max-w-3xl text-center">
              <span className="mb-3 block text-xs font-medium uppercase tracking-[0.25em] text-amber-300">
                Buyer Protections &amp; Saleroom Protocols
              </span>
              <h2 className="font-display text-2xl font-normal sm:text-3xl md:text-4xl">
                Institutional Rigor Built for Discreet Acquisition
              </h2>
              <div className="mx-auto mt-6 h-px w-12 bg-stone-700" />
            </div>

            <div className="grid grid-cols-1 gap-12 md:grid-cols-3 lg:gap-16">
              {PILLARS.map((p) => (
                <div key={p.no} className="flex flex-col">
                  <div className="mb-4 font-cinzel text-lg tracking-[0.2em] text-amber-200">{p.no}</div>
                  <h3 className="mb-3 font-display text-xl font-medium">{p.title}</h3>
                  <p className="text-sm font-light leading-relaxed text-stone-300">{p.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CLOSING NOTE */}
        <section className="w-full border-t border-stone-700/30 bg-neutral-900 px-5 py-20 md:px-10">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <div className="mb-4 text-amber-300">
              <span className="font-cinzel text-xs uppercase tracking-[0.3em]">Private Treaty &amp; Curated Salerooms</span>
            </div>
            <h3 className="mb-6 font-display text-2xl font-normal italic sm:text-3xl">
              “True stewardship requires both flawless attribution and absolute discretion.”
            </h3>
            <p className="mb-8 max-w-2xl text-sm font-light leading-relaxed text-stone-500 sm:text-base">
              NEXUS serves collectors whose acquisitions require absolute confidentiality. Membership and saleroom
              bidding accreditation are processed by private application through our Geneva, London, Zurich, and New
              York desks.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-light uppercase tracking-[0.2em] text-stone-300">
              <span>Geneva Freeports</span>
              <span className="text-stone-500">•</span>
              <span>London New Bond</span>
              <span className="text-stone-500">•</span>
              <span>Zurich Bahnhofstrasse</span>
              <span className="text-stone-500">•</span>
              <span>New York Madison</span>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="w-full border-t border-stone-700/20 bg-neutral-950 text-stone-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 py-12 md:flex-row md:px-10">
          <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:gap-6 sm:text-left">
            <span className="font-cinzel text-xs font-medium tracking-[0.2em] text-stone-200">NEXUS AUCTIONS</span>
            <span className="text-[11px] tracking-wider">GENEVA • LONDON • ZURICH • NEW YORK</span>
          </div>
          <div className="flex items-center gap-6 text-[11px] uppercase tracking-wider">
            <span>© 2026 NEXUS Auctions AG</span>
            <span className="hidden text-stone-500/40 sm:inline">|</span>
            <span>All Rights Reserved</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
