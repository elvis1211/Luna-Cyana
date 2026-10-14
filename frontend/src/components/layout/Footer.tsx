import { BRAND } from '../../utils/constants'

export function Footer() {
  const col = (title: string, items: string[]) => (
    <div className="flex flex-col gap-2">
      <h3 className="pb-1 text-xs font-semibold uppercase tracking-wide text-stone-200">{title}</h3>
      {items.map((t) => (
        <span key={t} className="text-sm leading-5 text-stone-300">{t}</span>
      ))}
    </div>
  )
  return (
    <footer className="bg-stone-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-12 px-6 pb-10 pt-16 lg:px-16">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="flex flex-col gap-4 md:pr-6">
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-medium uppercase tracking-wide text-stone-200">{BRAND}</span>
              <span className="text-xs font-semibold tracking-wider text-amber-200">Geneva • London • New York</span>
            </div>
            <p className="max-w-sm text-sm leading-5 text-stone-300">
              Global authority in the procurement, authentication, and curatorial presentation of blue-chip
              masterworks, rare timepieces, and royal provenance assets.
            </p>
          </div>
          {col('CURATED DEPARTMENTS', ['Fine Art & Sculptures', 'Haute Horlogerie', 'High Jewelry & Natural Pearls', 'Rare Automobilia', 'Historical Manuscripts'])}
          {col('CLIENT ADVISORY', ['Consignment Valuation', 'Private Treaty Sales', 'Museum Advisory & Loans', 'Condition Reports', 'Provenance Archival Service'])}
          <div className="flex flex-col gap-2">
            <h3 className="pb-1 text-xs font-semibold uppercase tracking-wide text-stone-200">AUCTION HALLMARKS</h3>
            <div className="rounded-xs bg-stone-900 p-2 text-xs leading-4 text-stone-300">
              <div className="font-semibold tracking-wider text-amber-300">CH-8803 GENÈVE</div>
              Licensed Canton Hall Auctioneers
            </div>
            <div className="rounded-xs bg-stone-900 p-2 text-xs leading-4 text-stone-300">
              <div className="font-semibold tracking-wider text-amber-300">AUTHENTICITY WARRANT</div>
              Full Lifetime Guarantee of Attribution
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 border-t border-zinc-800/60 pt-10 text-xs text-stone-300 md:flex-row">
          <span>© 2026 {BRAND} Fine Auctions. All rights reserved.</span>
          <span className="flex flex-wrap gap-x-4">
            <span>Conditions of Business</span>•<span>Buyer’s Premium</span>•<span>Discretion &amp; Privacy Policy</span>
          </span>
        </div>
      </div>
    </footer>
  )
}
