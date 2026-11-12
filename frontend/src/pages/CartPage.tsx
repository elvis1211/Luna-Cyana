import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Navbar } from '../components/layout/Navbar'
import { CartItemRow } from '../components/cart/CartItemRow'
import { RemoveLotsDialog } from '../components/cart/RemoveLotsDialog'
import { cartService } from '../services/cartService'
import { startCheckout } from '../services/paymentService'
import { getErrorMessage } from '../services/apiError'
import { paymentMoney as money } from '../utils/paymentFormat'
import { cartClass } from '../utils/cartStyles'
import type { Cart, CartItem, CartRemoveResult } from '../types/cart'

export function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null)
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // What the confirm dialog is about: one row, or every selected lot.
  const [removal, setRemoval] = useState<{ kind: 'one'; item: CartItem } | { kind: 'selected' } | null>(null)
  const lock = useRef(false)
  const navigate = useNavigate()
  const load = useCallback(async () => {
    const next = await cartService.list(page)
    setCart(next); setPage(next.pagination.page)
    window.dispatchEvent(new CustomEvent('nexus:cart-changed', { detail: next.total_items }))
  }, [page])
  useEffect(() => {
    let active = true
    const refresh = () => {
      if (lock.current) return
      void cartService.list(page).then(next => {
        if (active) { setCart(next); setPage(next.pagination.page); window.dispatchEvent(new CustomEvent('nexus:cart-changed', { detail: next.total_items })) }
      }).catch(e => { if (active) setError(getErrorMessage(e)) })
    }
    refresh()
    const interval = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => { active = false; clearInterval(interval); window.removeEventListener('focus', refresh) }
  }, [page])
  useEffect(() => {
    const deadlines = cart?.items.flatMap(item => item.item_status === 'AVAILABLE' && item.deadline ? [Date.parse(item.deadline.expires_at)] : []) ?? []
    if (!deadlines.length) return
    const timer = window.setTimeout(() => void load().catch(e => setError(getErrorMessage(e))), Math.min(2147483647, Math.max(0, Math.min(...deadlines) - Date.now()) + 100))
    return () => clearTimeout(timer)
  }, [cart, load])
  async function select(selected: boolean, ids?: string[]) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await cartService.select(selected, ids); await load() }
    catch (e) { setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  // AC-03: after the server confirms, reload so the list, Summary and the header badge show the new cart.
  async function removeLots(action: () => Promise<CartRemoveResult>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setNotice('')
    try { const result = await action(); await load(); setNotice(result.message) }
    catch (e) {
      setError(getErrorMessage(e)) // AC-04: "Cart item not found" / "This lot is being paid and cannot be removed"
      void load().catch(() => undefined) // the cart may have changed under us; resync quietly
    } finally { lock.current = false; setBusy(false); setRemoval(null) }
  }
  async function checkout() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await startCheckout(); navigate('/buyer/payment') }
    catch (e) { setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  const selectedCount = cart?.selected_count ?? 0
  // The warning is driven by the server's status only: AVAILABLE is exactly what the server treats as a payable won lot.
  const wonRemoval = removal?.kind === 'selected' || removal?.item.item_status === 'AVAILABLE'
  const available = cart?.selectable_count ?? cart?.items.filter(item => item.item_status === 'AVAILABLE').length ?? 0
  const allSelected = available > 0 && cart?.selected_count === available
  return <div className={cartClass('cart-shell')}><Navbar />
    <main className="mx-auto max-w-[1360px] px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><h1 className="font-display text-3xl text-stone-100">Your cart</h1><Link className="text-sm text-[#a3e9ef] underline" to="/buyer/wallet">My wallet</Link></div>
      {error && <div role="alert" className="mb-5 rounded-lg bg-red-400/10 p-4 text-red-200">{error}<button className="ml-4 underline" disabled={busy} onClick={() => void load().then(() => setError('')).catch(e => setError(getErrorMessage(e)))}>Retry</button></div>}
      {notice && <div role="status" className="mb-5 flex items-center justify-between gap-4 rounded-lg bg-emerald-400/10 p-4 text-emerald-200">{notice}<button className="underline" onClick={() => setNotice('')}>Dismiss</button></div>}
      {!cart ? <p role="status">Loading cart…</p> : !cart.total_items ? <section className="rounded-xl border border-white/10 bg-[#0a2537] px-6 py-14 text-center"><h2 className="font-display text-2xl">Your cart is empty</h2><p className="mt-3 text-sm text-stone-400">Products you win at auction can be paid for here.</p><Link className="nx-gold mt-6 inline-block rounded-lg bg-[#5fcbd6] px-6 py-3 font-semibold text-neutral-950" to="/buyer/auctions">Browse auctions</Link></section> : <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="Cart items"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={allSelected} disabled={busy || !available} onChange={() => void select(!allSelected)} className="accent-[#5fcbd6]" />Select all available ({available})</label>
            <button type="button" className="inline-flex items-center gap-1 text-sm text-red-300 underline-offset-2 hover:underline disabled:opacity-40" disabled={busy || !selectedCount} onClick={() => setRemoval({ kind: 'selected' })}>Remove selected ({selectedCount})</button></div>
          {cart.items.map(item => <CartItemRow key={item.cart_product_id} item={item} busy={busy} onSelect={() => void select(!item.is_selected, [item.cart_product_id])} onRemove={() => setRemoval({ kind: 'one', item })} />)}
          {cart.pagination.total_pages > 1 && <nav aria-label="Cart pagination" className="mt-5 flex items-center justify-center gap-5 text-sm"><button disabled={busy || page <= 1} onClick={() => setPage(page - 1)} className="text-[#a3e9ef] disabled:opacity-40">Previous</button><span>Page {page} / {cart.pagination.total_pages}</span><button disabled={busy || page >= cart.pagination.total_pages} onClick={() => setPage(page + 1)} className="text-[#a3e9ef] disabled:opacity-40">Next</button></nav>}
        </section>
        <aside className="space-y-5 rounded-xl border border-white/10 bg-[#0a2537] p-6"><h2 className="font-display text-xl">Summary</h2><p className="text-sm text-stone-400">{cart.selected_count} products selected</p><dl className="space-y-4 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{money(cart.summary.subtotal)}</dd></div><div className="flex justify-between"><dt>VAT 10%</dt><dd>{money(cart.summary.tax_amount)}</dd></div><div className="flex justify-between border-t border-white/10 pt-4 font-semibold"><dt>Estimated total</dt><dd>{money(cart.summary.total_amount)}</dd></div></dl><p className="text-xs leading-relaxed text-stone-400">Apply a voucher, choose shipping and review your deposit deduction at checkout.</p><button className="nx-gold w-full rounded-lg bg-[#5fcbd6] px-4 py-3 font-bold text-neutral-950 disabled:opacity-40" disabled={busy || !cart.selected_count} onClick={() => void checkout()}>{busy ? 'Processing…' : 'Continue to payment'}</button></aside>
      </div>}
    </main>
    {removal && <RemoveLotsDialog won={wonRemoval} count={removal.kind === 'selected' ? selectedCount : 1} busy={busy} onCancel={() => setRemoval(null)}
      onConfirm={() => void removeLots(() => removal.kind === 'selected' ? cartService.removeSelected() : cartService.remove(removal.item.cart_product_id))} />}
  </div>
}
