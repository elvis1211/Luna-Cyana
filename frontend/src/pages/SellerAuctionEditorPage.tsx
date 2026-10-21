import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert } from '../components/common/Alert'
import { Icon } from '../components/common/Icon'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { ProductImage } from '../components/common/ProductImage'
import { productService } from '../services/productService'
import { sellerAuctionService } from '../services/sellerAuctionService'
import { getErrorMessage } from '../services/apiError'
import { formatVnd } from '../utils/format'
import type { Product, ProductStatus } from '../types/product'
import type { SellerAuction, SellerAuctionUpsertPayload } from '../types/sellerAuction'

type FormState = {
  items: { productId: string; quantity: number }[]
  title: string
  startingPrice: string
  increment: string
  startDate: string
  startClock: string
  endDate: string
  endClock: string
  reserve: string
  buyNow: string
  extended: boolean
  description: string
}

const inputClass = 'w-full rounded-md border border-zinc-700 bg-neutral-950 px-3.5 py-3 text-sm text-stone-100 outline-none transition focus:border-[#F2CA50]'
const sectionClass = 'rounded-xl border border-zinc-800 bg-[#1C1B1B] p-5 sm:p-6'

function dateTimeInputValue(value: string) {
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString()
  return { date: local.slice(0, 10), time: local.slice(11, 16) }
}

function defaultForm(products: Product[]): FormState {
  const start = new Date(Date.now() + 24 * 60 * 60_000)
  start.setMinutes(0, 0, 0)
  const end = new Date(start.getTime() + 24 * 60 * 60_000)
  const product = products[0]
  const startFields = dateTimeInputValue(start.toISOString())
  const endFields = dateTimeInputValue(end.toISOString())
  return {
    items: product ? [{ productId: product.productId, quantity: 1 }] : [],
    title: product?.productName ?? '',
    startingPrice: '',
    increment: '',
    startDate: startFields.date,
    startClock: startFields.time,
    endDate: endFields.date,
    endClock: endFields.time,
    reserve: '', buyNow: '', extended: true, description: product?.description ?? '',
  }
}

function auctionForm(products: Product[], auction: SellerAuction): FormState {
  const base = defaultForm(products)
  const dateStart = dateTimeInputValue(auction.start_time)
  const dateEnd = dateTimeInputValue(auction.end_time)
  const requestedItems = auction.items?.length
    ? auction.items.map((item) => ({ productId: item.product_id, quantity: item.quantity }))
    : [{ productId: auction.product_id, quantity: auction.lot_count }]
  const items = requestedItems.map((item) => ({
    ...item,
    productId: products.some((productItem) => productItem.productId === item.productId) ? item.productId : products[0]?.productId ?? item.productId,
  }))
  const product = products.find((item) => item.productId === items[0]?.productId) ?? products[0]
  return {
    ...base,
    items,
    title: auction.title,
    startingPrice: String(auction.starting_price ?? auction.estimate_low),
    increment: String(auction.bid_increment ?? Math.round((auction.starting_price ?? auction.estimate_low) * 0.05)),
    startDate: dateStart.date,
    startClock: dateStart.time,
    endDate: dateEnd.date,
    endClock: dateEnd.time,
    reserve: auction.reserve_price ? String(auction.reserve_price) : '',
    buyNow: auction.buy_now_price ? String(auction.buy_now_price) : '',
    extended: auction.extended_bidding ?? true,
    description: auction.description ?? product?.description ?? '',
  }
}

function amount(value: string) {
  const parsed = Number(value.replace(/[,.\s]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

export function SellerAuctionEditorPage() {
  const { auctionId } = useParams()
  const navigate = useNavigate()
  const editing = Boolean(auctionId)
  const [products, setProducts] = useState<Product[]>([])
  const [form, setForm] = useState<FormState | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let alive = true
    Promise.all([
      productService.myProducts({ size: 100 }).catch(() => productService.list()),
      auctionId ? sellerAuctionService.myAuctions({ search: auctionId, page: 1, size: 1 }) : Promise.resolve(null),
    ])
      .then(([inventory, auctions]) => {
        if (!alive) return
        const rawItems = (inventory?.items ?? []) as unknown as Array<Record<string, unknown>>
        const items: Product[] = rawItems.map((item) => ({
          productId: String(item.productId ?? item.product_id ?? ''),
          productName: String(item.productName ?? item.product_name ?? ''),
          categoryId: String(item.categoryId ?? item.category_name ?? ''),
          discountId: (item.discountId as string | null) ?? null,
          description: String(item.description ?? ''),
          price: typeof item.price === 'number' ? item.price : 0,
          currency: String(item.currency ?? 'VND'),
          status: (item.status as ProductStatus) ?? 'ACTIVE',
          imageUrl: (item.imageUrl as string | null) ?? (item.primary_image_url as string | null) ?? null,
          stockQuantity: typeof item.stockQuantity === 'number' ? item.stockQuantity : 1,
          createdAt: String(item.createdAt ?? item.created_at ?? ''),
        })).filter((item) => item.status === 'ACTIVE')
        setProducts(items)
        const auction = auctions?.data.find((item) => item.auction_id === auctionId)
        if (editing && (!auction || (auction.status !== 'DRAFT' && auction.status !== 'SCHEDULED'))) {
          setError('This auction can no longer be edited.')
          return
        }
        setForm(auction ? auctionForm(items, auction) : defaultForm(items))
      })
      .catch((cause) => alive && setError(getErrorMessage(cause)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [auctionId, editing])

  const selectedProducts = form?.items.map((item) => ({
    ...item,
    product: products.find((product) => product.productId === item.productId),
  })).filter((item) => item.product)
  const selectedProduct = selectedProducts?.[0]?.product
  const visibleProducts = useMemo(() => {
    const matchingProducts = products.filter((product) => `${product.productName} ${product.productId} ${product.categoryId}`.toLowerCase().includes(search.toLowerCase()))
    const selectedIds = new Set(form?.items.map((item) => item.productId) ?? [])
    return matchingProducts.sort((first, second) => Number(selectedIds.has(second.productId)) - Number(selectedIds.has(first.productId)))
  }, [form?.items, products, search])
  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => current ? { ...current, [key]: value } : current)

  async function submit(status: 'DRAFT' | 'SCHEDULED') {
    if (!form) return
    if (!form.items.length || !selectedProduct) {
      setError('Select at least one inventory item before saving this auction.')
      return
    }
    const start = new Date(`${form.startDate}T${form.startClock}`)
    const end = new Date(`${form.endDate}T${form.endClock}`)
    if (!form.items.length || !form.title.trim() || amount(form.startingPrice) <= 0 || amount(form.increment) <= 0 || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      setError('Please enter a title, positive starting price and bid increment, and an end time after the start time.')
      return
    }
    if (status === 'SCHEDULED' && start <= new Date()) {
      setError('Choose a future start date and time before publishing.')
      return
    }
    if (form.buyNow && amount(form.buyNow) <= amount(form.startingPrice)) {
      setError('Buy now price must be higher than the starting price.')
      return
    }
    setSaving(true)
    setError(null)
    const payload: SellerAuctionUpsertPayload = {
      items: form.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
      product_id: form.items[0].productId,
      title: form.title.trim(),
      category: selectedProduct.categoryId,
      brand: selectedProduct.productName.split(' ').slice(0, 2).join(' '),
      location: 'Geneva, Switzerland',
      lot_count: form.items.reduce((total, item) => total + item.quantity, 0),
      format: 'TIMED',
      image_url: selectedProduct.imageUrl ?? null,
      starting_price: amount(form.startingPrice),
      bid_increment: amount(form.increment),
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      reserve_price: form.reserve ? amount(form.reserve) : null,
      buy_now_price: form.buyNow ? amount(form.buyNow) : null,
      extended_bidding: form.extended,
      description: form.description,
    }
    try {
      const auction = editing
        ? await sellerAuctionService.updateAuction(auctionId!, payload, status)
        : await sellerAuctionService.createAuction(payload, status)
      navigate(`/seller/auction/${encodeURIComponent(auction.auction_id)}`)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-stone-200">
      <Navbar />
      <main className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-8 lg:px-16">
        <Link to="/seller/auctions" className="inline-flex items-center gap-2 text-xs text-stone-400 transition hover:text-[#F2CA50]"><Icon name="arrow_back" /> Back to My Auctions</Link>
        <header className="mb-8 mt-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">Consignment mandate · {editing ? 'Auction setup' : 'Draft setup'}</p>
          <h1 className="mt-2 font-display text-4xl text-stone-100">{editing ? 'Edit Auction' : 'Create Auction'}</h1>
          <p className="mt-2 text-sm text-stone-400">Select an item from your inventory, set auction terms, and preview the listing.</p>
        </header>
        {error && <div className="mb-5"><Alert>{error}</Alert></div>}
        {loading ? <div className="animate-pulse rounded-xl bg-[#1C1B1B] p-10 text-sm text-stone-500">Loading inventory…</div> : !form ? <div className="rounded-xl border border-zinc-800 bg-[#1C1B1B] p-6 text-sm text-stone-400">Unable to open this auction setup.</div> : (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-6">
              <section className={sectionClass}>
                <SectionHeading step="1" title="Select Item from Inventory" subtitle="Choose an item already added to your seller inventory." />
                <label className="mt-5 flex items-center gap-2 rounded-md border border-zinc-800 bg-neutral-950 px-3.5 py-3 text-stone-500"><Icon name="search" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by item name or reference…" className="min-w-0 flex-1 bg-transparent text-sm text-stone-100 outline-none" /></label>
                <div className="mt-3 max-h-[390px] space-y-2 overflow-y-auto">
                  {visibleProducts.map((product) => {
                    const selectedItem = form.items.find((item) => item.productId === product.productId)
                    const selected = Boolean(selectedItem)
                    const maxQuantity = Math.max(1, product.stockQuantity ?? 10)
                    return <div key={product.productId} className={`rounded-lg border transition ${selected ? 'border-[#F2CA50] bg-[#F2CA50]/5' : 'border-zinc-800 hover:border-zinc-600'}`}>
                      <button type="button" onClick={() => setForm((current) => {
                        if (!current) return current
                        const hasItem = current.items.some((item) => item.productId === product.productId)
                        return { ...current, items: hasItem ? current.items.filter((item) => item.productId !== product.productId) : [...current.items, { productId: product.productId, quantity: 1 }] }
                      })} aria-pressed={selected} className="flex w-full items-center gap-4 p-3 text-left">
                        <div className="relative size-16 shrink-0 overflow-hidden rounded-md bg-neutral-950"><ProductImage src={product.imageUrl} alt={product.productName} /></div>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-stone-100">{product.productName}</span><span className="mt-1 block text-xs text-stone-500">{product.productId} · {product.categoryId}</span><span className="mt-1 block text-xs text-[#F2CA50]">{product.price > 0 ? `Inventory value ${formatVnd(product.price)} · ` : ''}{maxQuantity} available</span></span>
                        <Icon name={selected ? 'check_circle' : 'radio_button_unchecked'} className={selected ? 'text-xl text-[#F2CA50]' : 'text-xl text-stone-600'} />
                      </button>
                      {selectedItem && <div className="flex items-center justify-between border-t border-white/10 px-3 py-2.5 text-xs"><span className="text-stone-400">Quantity for this item</span><div className="flex items-center gap-3"><button type="button" aria-label={`Decrease ${product.productName} quantity`} disabled={selectedItem.quantity <= 1} onClick={() => setForm((current) => current ? { ...current, items: current.items.map((item) => item.productId === product.productId ? { ...item, quantity: Math.max(1, item.quantity - 1) } : item) } : current)} className="grid size-7 place-items-center rounded border border-zinc-700 text-stone-200 disabled:opacity-40">−</button><span className="min-w-5 text-center tabular-nums text-stone-100">{selectedItem.quantity}</span><button type="button" aria-label={`Increase ${product.productName} quantity`} disabled={selectedItem.quantity >= maxQuantity} onClick={() => setForm((current) => current ? { ...current, items: current.items.map((item) => item.productId === product.productId ? { ...item, quantity: Math.min(maxQuantity, item.quantity + 1) } : item) } : current)} className="grid size-7 place-items-center rounded border border-zinc-700 text-stone-200 disabled:opacity-40">+</button></div></div>}
                    </div>
                  })}
                  {!visibleProducts.length && <p className="py-8 text-center text-sm text-stone-500">No eligible inventory items found.</p>}
                </div>
              </section>

              <section className={sectionClass}>
                <SectionHeading step="2" title="Auction Details" subtitle="Set the opening bid and auction timeframe." />
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label="Auction title" className="sm:col-span-2"><input value={form.title} onChange={(event) => setField('title', event.target.value)} className={inputClass} /></Field>
                  <Field label="Starting price (VND)"><input inputMode="numeric" value={form.startingPrice} onChange={(event) => setField('startingPrice', event.target.value)} className={inputClass} /></Field>
                  <Field label="Bid increment (VND)"><input inputMode="numeric" value={form.increment} onChange={(event) => setField('increment', event.target.value)} className={inputClass} /></Field>
                  <div className="grid gap-3 sm:grid-cols-2"><Field label="Start date"><input type="date" value={form.startDate} onChange={(event) => setField('startDate', event.target.value)} className={inputClass} /></Field><Field label="Start time"><input type="time" value={form.startClock} onChange={(event) => setField('startClock', event.target.value)} className={inputClass} /></Field></div>
                  <div className="grid gap-3 sm:grid-cols-2"><Field label="End date"><input type="date" value={form.endDate} onChange={(event) => setField('endDate', event.target.value)} className={inputClass} /></Field><Field label="End time"><input type="time" value={form.endClock} onChange={(event) => setField('endClock', event.target.value)} className={inputClass} /></Field></div>
                  <p className="sm:col-span-2 text-xs text-stone-500">Use the calendar to choose a date or type a date/time directly. Times use your local timezone; the end must follow the start.</p>
                </div>
              </section>

              <section className={sectionClass}>
                <SectionHeading step="3" title="Optional Settings" subtitle="Configure reserve, buy-now, and bidding preferences." />
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label="Reserve price (VND)"><input inputMode="numeric" value={form.reserve} onChange={(event) => setField('reserve', event.target.value)} placeholder="Optional" className={inputClass} /></Field>
                  <Field label="Buy now price (VND)"><input inputMode="numeric" value={form.buyNow} onChange={(event) => setField('buyNow', event.target.value)} placeholder="Optional" className={inputClass} /></Field>
                </div>
                <div className="mt-4 divide-y divide-white/10">
                  <Toggle label="Extended bidding" description="Extend the auction when bids arrive near closing." checked={form.extended} onChange={(value) => setField('extended', value)} />
                </div>
                <Field label="Seller notes" className="mt-4"><textarea rows={3} value={form.description} onChange={(event) => setField('description', event.target.value)} className={`${inputClass} resize-y`} /></Field>
              </section>
              <div className="flex flex-wrap justify-end gap-3">
                <Link to="/seller/auctions" className="rounded-md border border-zinc-700 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-stone-300 transition hover:border-stone-500">Cancel</Link>
                <button type="button" disabled={saving} onClick={() => void submit('DRAFT')} className="rounded-md border border-zinc-700 bg-[#1C1B1B] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-stone-200 transition hover:border-[#F2CA50] disabled:opacity-50">Save Draft</button>
                <button type="button" disabled={saving || !selectedProduct} onClick={() => void submit('SCHEDULED')} className="rounded-md bg-[#F2CA50] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-950 transition hover:bg-amber-200 disabled:opacity-50">{saving ? 'Saving…' : 'Publish & Schedule Auction'}</button>
              </div>
            </div>

            <aside className="space-y-4 xl:sticky xl:top-24">
              <section className="overflow-hidden rounded-xl border border-zinc-800 bg-[#1C1B1B]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-[10px] font-semibold uppercase tracking-wider"><span className="inline-flex items-center gap-2 text-stone-300"><Icon name="visibility" className="text-[#F2CA50]" /> Saleroom preview</span><span className="text-[#F2CA50]">Draft preview</span></div>
                <div className="p-4">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-neutral-950"><ProductImage src={selectedProduct?.imageUrl} alt={selectedProduct?.productName} /><span className="absolute left-3 top-3 rounded bg-black/70 px-2 py-1 text-[9px] uppercase text-[#F2CA50]">Upcoming lot #01</span></div>
                  <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F2CA50]">{selectedProduct?.categoryId ?? 'Inventory item'}</p>
                  <h2 className="mt-2 font-display text-2xl leading-tight text-stone-100">{form.title || 'Auction title'}</h2>
                  <p className="mt-2 line-clamp-3 text-xs leading-5 text-stone-400">{form.description || selectedProduct?.description || 'Item description preview.'}</p>
                  <div className="mt-5 grid grid-cols-2 gap-2"><PreviewValue label="Starting price" value={form.startingPrice ? formatVnd(amount(form.startingPrice)) : '—'} /><PreviewValue label="Bid increment" value={form.increment ? formatVnd(amount(form.increment)) : '—'} /></div>
                  <p className="mt-3 text-xs text-stone-500">{selectedProducts?.length ?? 0} items · {form.items.reduce((sum, item) => sum + item.quantity, 0)} lots</p>
                  <div className="mt-3 rounded-md bg-neutral-950 p-3 text-xs text-stone-400"><Icon name="schedule" className="mr-2 text-[#F2CA50]" />{form.startDate} at {form.startClock}<br /><span className="ml-7">to {form.endDate} at {form.endClock}</span></div>
                </div>
              </section>
              <section className="rounded-xl border border-zinc-800 bg-[#1C1B1B] p-4"><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F2CA50]">Setup checklist</p><ul className="mt-3 space-y-2 text-xs text-stone-400"><li><Icon name="check_circle" className="mr-2 text-[#F2CA50]" />Inventory item selected</li><li><Icon name="check_circle" className="mr-2 text-[#F2CA50]" />Starting bid and increment set</li><li><Icon name="check_circle" className="mr-2 text-[#F2CA50]" />Auction schedule configured</li></ul></section>
            </aside>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}

function SectionHeading({ step, title, subtitle }: { step: string; title: string; subtitle: string }) {
  return <div className="flex items-start gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#F2CA50] text-xs font-bold text-neutral-950">{step}</span><div><h2 className="font-display text-xl text-stone-100">{title}</h2><p className="mt-1 text-xs text-stone-500">{subtitle}</p></div></div>
}

function Field({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return <label className={`block min-w-0 ${className}`}><span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-stone-400">{label}</span>{children}</label>
}

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex cursor-pointer items-center justify-between gap-4 py-4"><span><span className="block text-sm font-medium text-stone-200">{label}</span><span className="mt-1 block text-xs leading-5 text-stone-500">{description}</span></span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-4 accent-[#F2CA50]" /></label>
}

function PreviewValue({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-md bg-neutral-950 p-3"><p className="text-[9px] uppercase tracking-wider text-stone-500">{label}</p><p className="mt-1 truncate text-xs font-semibold text-[#F2CA50]">{value}</p></div>
}
