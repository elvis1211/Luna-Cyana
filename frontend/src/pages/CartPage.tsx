import { CART_IMAGES } from '../utils/cartImages'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { Icon } from '../components/common/Icon'
import { CartItemRow } from '../components/cart/CartItemRow'
import { cartService, initializeCartVisit } from '../services/cartService'
import { USE_MOCK } from '../services/config'
import { ApiError, getErrorMessage } from '../services/apiError'
import type { Cart, Voucher } from '../types/cart'
import { cartClass } from '../utils/cartStyles'

const money = (value: number) => `${value.toLocaleString('en-US')} ₫`
const highlights = [
  { id: 'PRD-5270P-01', label: 'RARE', lot: '084 · HOROLOGY', name: 'Chronographe Royal Perpetual', description: 'Bespoke manual calibre with lunar disc in an 18k yellow gold casing.', location: 'Geneva, CH', price: 150000, image: CART_IMAGES['PRD-5270P-01'] },
  { id: 'PRD-DSR-420', label: 'ATELIER', lot: '112 · HIGH JEWELRY', name: 'Solitaire Étoile 4.2ct Ruby', description: 'Natural gemstone with a certified gem laboratory report and royal lineage.', location: 'Ceylon', price: 160000, image: CART_IMAGES['PRD-DSR-420'] },
  { id: 'PRD-CRASH-056', label: 'UNIQUE', lot: '056 · MASTERPIECE', name: 'Cartier Crash Skeleton Watch', description: 'Hand-finished bridges and an exquisite rose gold case. Private allocation.', location: 'Paris', price: 220000, image: CART_IMAGES['PRD-CRASH-056'] },
]

export function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null)
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [code, setCode] = useState('')
  const [page, setPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [details, setDetails] = useState(false)
  const [review, setReview] = useState(false)
  const lock = useRef(false)
  const initialization = useRef<Promise<void> | null>(null)
  const load = useCallback(async () => {
    const [next, offers] = await Promise.all([cartService.list(page), cartService.vouchers()])
    setCart(next); setVouchers(offers.data); setPageInput(String(next.pagination.page))
    window.dispatchEvent(new CustomEvent('nexus:cart-changed', { detail: next.total_items }))
  }, [page])
  useEffect(() => {
    let active = true
    initialization.current ??= initializeCartVisit()
    initialization.current.then(() => Promise.all([cartService.list(page), cartService.vouchers()])).then(([next, offers]) => {
      if (active) { setCart(next); setVouchers(offers.data); setPageInput(String(next.pagination.page)) }
    }).catch(e => { if (active) setError(getErrorMessage(e)) })
    return () => { active = false }
  }, [page])
  useEffect(() => {
    const deadlines = cart?.items.flatMap(item => item.item_status === 'AVAILABLE' && item.deadline ? [Date.parse(item.deadline.expires_at)] : []) ?? []
    if (!deadlines.length) return
    const timeout = setTimeout(() => {
      void load().catch(e => setError(getErrorMessage(e)))
    }, Math.min(2147483647, Math.max(0, Math.min(...deadlines) - Date.now()) + 100))
    return () => clearTimeout(timeout)
  }, [cart, load])
  async function act(action: () => Promise<unknown>, success = '') {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setMessage(''); setReview(false)
    try { const result = await action(); await load(); setMessage(typeof result === 'string' ? result : success) }
    catch (e) { setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  async function checkout() {
    await act(async () => {
      const result = await cartService.validate()
      if (!result.is_valid) throw new ApiError(409, result.issues.map(i => i.message).join(' '))
    }, USE_MOCK ? 'Demo validation passed. No payment has been taken and no order has been created.' : 'Cart validated. Checkout integration is not available yet.')
  }
  const selectable = cart?.items ?? []
  const allSelected = selectable.length > 0 && selectable.every(i => i.is_selected)
  return <div className={cartClass('cart-shell')}><Navbar /><main className={cartClass('cart-page')}>
    <nav className={cartClass('cart-breadcrumb')} aria-label="Breadcrumb"><Link to="/">HOME</Link><span>/</span><span>CART</span></nav>
    {error && <div role="alert" className={cartClass('cart-error')}>{error}<button disabled={busy} onClick={() => void act(load)}>Thử lại</button></div>}
    {message && <div role="status" className={cartClass('cart-message')}>{message}</div>}
    {!cart ? <div className={cartClass('cart-loading')} role="status">Loading your private collection…</div> : cart.total_items === 0 ? <>
      <section className={cartClass('cart-empty')}><div className={cartClass('cart-empty-icon')}><Icon name="shopping_bag" /></div><h1>Your Cart is Empty</h1><p>Discover our curated collection of fine horology, rare gemstones, and private atelier pieces awaiting your acquisition.</p><a className={cartClass('cart-primary')} href="#cart-collection">EXPLORE COLLECTION <Icon name="arrow_forward" /></a><div className={cartClass('cart-assurances')}>VAULT ESCROW SETTLEMENT <span>·</span> GLOBAL INSURED FREIGHT <span>·</span> CERTIFIED AUTHENTICITY</div></section>
      <section id="cart-collection" className={cartClass('cart-highlights')}><div className={cartClass('cart-section-heading')}><div><span className={cartClass('cart-eyebrow')}>PRIVÉ SELECTION</span><h2>Curator’s Highlights</h2><p>Rare lots open for acquisition &amp; immediate private offer</p></div><Link to="/">VIEW CATALOG <Icon name="arrow_forward" /></Link></div><div className={cartClass('cart-highlight-grid')}>{highlights.map(item => <article className={cartClass('cart-highlight')} key={item.id}><div className={cartClass('cart-highlight-image')}><img src={item.image} alt={item.name} /><span>{item.label}</span><small>{item.location}</small></div><p className={cartClass('cart-eyebrow cart-muted')}>LOT {item.lot}</p><h3>{item.name}</h3><p>{item.description}</p><div className={cartClass('cart-highlight-price')}><div><span className={cartClass('cart-eyebrow cart-muted')}>CURRENT VALUATION</span><strong>{money(item.price)}</strong></div><button aria-label={`Add ${item.name} to cart`} disabled={busy} onClick={() => void act(() => cartService.add(item.id), 'Added to your cart.')}><Icon name="add_shopping_cart" /></button></div></article>)}</div></section>
      <div className={cartClass('cart-concierge')}><Icon name="support_agent" /><div><h3>Seeking a specific private allocation?</h3><p>Nexus Concierge sources unlisted private collection pieces directly from vetted estates.</p></div><button onClick={() => setMessage('Concierge requests are not connected in this demo.')}>REQUEST ASSISTANCE <Icon name="arrow_forward" /></button></div>
    </> : <>
      <div className={cartClass('cart-title')}><h1>Your Cart</h1><span>{cart.total_items} ITEMS</span></div>
      <div className={cartClass('cart-layout')}><section aria-label="Cart items"><div className={cartClass('cart-selection')}><label><input type="checkbox" aria-label="Select all items" disabled={busy || !selectable.length} checked={allSelected} onChange={() => void act(() => cartService.select(!allSelected))} /> SELECT ALL ({cart.total_items} ITEMS)</label><button disabled={busy || !cart.selected_count} onClick={() => void act(cartService.removeSelected, 'Selected items removed.')}><Icon name="delete" /> REMOVE SELECTED</button></div>
      {cart.items.map(item => <CartItemRow key={item.cart_product_id} item={item} busy={busy} onSelect={() => void act(() => cartService.select(!item.is_selected, [item.cart_product_id]))} onRemove={() => void act(() => cartService.remove(item.cart_product_id), 'Item removed.')} onNotify={() => void act(async () => { const result = await cartService.notify(item.cart_product_id); return result.message })} />)}
      <nav className={cartClass('cart-pagination')} aria-label="Cart pagination"><div><button aria-label="Previous page" disabled={busy || cart.pagination.page <= 1} onClick={() => setPage(cart.pagination.page - 1)}>‹</button>{Array.from({ length: cart.pagination.total_pages }, (_, i) => <button key={i} disabled={busy} aria-current={cart.pagination.page === i + 1 ? 'page' : undefined} onClick={() => setPage(i + 1)}>{i + 1}</button>)}<button aria-label="Next page" disabled={busy || cart.pagination.page >= cart.pagination.total_pages} onClick={() => setPage(cart.pagination.page + 1)}>›</button></div><form onSubmit={e => { e.preventDefault(); const n = Number(pageInput); if (Number.isInteger(n) && n > 0 && n <= cart.pagination.total_pages) setPage(n) }}><label htmlFor="cart-page-number">PAGE:</label><input id="cart-page-number" type="number" min="1" max={cart.pagination.total_pages} value={pageInput} onChange={e => setPageInput(e.target.value)} /><button disabled={busy}>GO</button></form></nav></section>
      <aside className={cartClass('cart-summary')}><h2>Order Summary</h2><div className={cartClass('cart-reference cart-mono')}><span>CUSTODIAL REFERENCE:</span><strong>{cart.cart_id}</strong></div><div className={cartClass('cart-summary-selected cart-mono')}><span>SELECTED ITEMS:</span><strong>{cart.selected_count} items selected</strong></div>
      <form onSubmit={e => { e.preventDefault(); void act(() => cartService.applyVoucher(code), 'Voucher applied.') }}><label className={cartClass('cart-code-label')} htmlFor="voucher-code">PROMOTIONAL / CUSTODIAL CODE <span>{vouchers.length} AVAILABLE</span></label><div className={cartClass('cart-code-input')}><input id="voucher-code" placeholder="Enter voucher code" value={code} onChange={e => setCode(e.target.value)} /><button disabled={busy || !code.trim() || !!cart.voucher}>APPLY</button></div></form>
      {cart.voucher && <div className={cartClass('cart-applied')}><span>Code applied: {cart.voucher.code}<strong>−{money(cart.voucher.discount_amount)}</strong></span><button disabled={busy} aria-label="Remove voucher" onClick={() => void act(cartService.removeVoucher)}>×</button></div>}
      <div className={cartClass('cart-voucher-heading')}><span>SELECT AVAILABLE VOUCHER:</span><button onClick={() => setDetails(!details)}>{details ? 'Hide details' : 'View details'}</button></div><div className={cartClass('cart-vouchers')}>{vouchers.map(v => <div className={cartClass(`cart-voucher ${v.is_applied ? 'applied' : ''}`)} key={v.code}><div><strong>{v.code}</strong><small>−{money(v.discount_value)}</small>{details && <p>{v.description}</p>}{!v.is_applicable && <p>{v.reason}</p>}</div><button disabled={busy || !v.is_applicable || v.is_applied || !!cart.voucher} onClick={() => void act(() => cartService.applyVoucher(v.code), 'Voucher applied.')}>{v.is_applied ? 'APPLIED' : 'APPLY'}</button></div>)}</div>
      <div className={cartClass('cart-totals')}><div><span>Subtotal (Gross)</span><strong>{money(cart.summary.subtotal)}</strong></div><div className={cartClass('cart-discount')}><span>Discount (VIP Client Tier)</span><strong>−{money(cart.summary.discount_amount)}</strong></div><div><span>Estimated Tax / Duties (VAT 0% Freezone)</span><strong>{money(cart.summary.tax_amount)}</strong></div>{cart.summary.shipping_fee > 0 && <div><span>Shipping</span><strong>{money(cart.summary.shipping_fee)}</strong></div>}</div><div className={cartClass('cart-final')}><div><span>FINAL SETTLEMENT</span><h3>Total Payable</h3></div><strong>{money(cart.summary.total_amount)}</strong></div><button className={cartClass('cart-primary cart-checkout')} disabled={busy || !cart.selected_count} onClick={() => setReview(true)}><Icon name="lock" />PROCEED TO SECURE CHECKOUT</button>
      {review && <div className={cartClass('cart-review')} role="region" aria-label="Review checkout"><p>Review {cart.selected_count} selected items at the displayed prices. {USE_MOCK ? 'This demo only validates your cart; it does not place an order or charge you.' : 'Validate availability before continuing.'}</p><button disabled={busy} onClick={() => void checkout()}>CONFIRM &amp; VALIDATE</button><button onClick={() => setReview(false)}>Cancel</button></div>}
      </aside></div>
    </>}
  </main><Footer /></div>
}





