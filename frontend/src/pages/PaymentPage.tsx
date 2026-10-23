import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../components/layout/Navbar'
import { Footer } from '../components/layout/Footer'
import { Icon } from '../components/common/Icon'
import { PaymentLot } from '../components/payment/PaymentLot'
import { paymentMoney as money } from '../utils/paymentFormat'
import { useCountdown } from '../hooks/useCountdown'
import { getErrorMessage } from '../services/apiError'
import { isValidAddress, saveDeliveryAddress } from '../services/savedAddressService'
import { getPaymentOptions, getSession, submitPayment } from '../services/paymentService'
import type { CheckoutSession, DeliveryAddress, PaymentMethod, PaymentOptions } from '../types/payment'

const panel = 'rounded-2xl border border-white/10 bg-[#202020] p-5 sm:p-6'
const inputStyle = 'mt-2 w-full rounded-lg border border-white/15 bg-neutral-950/60 px-3 py-3 text-sm text-stone-100 outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20'
const primary = 'flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-4 text-sm font-bold text-neutral-950 transition hover:bg-[#E5C365] disabled:cursor-not-allowed disabled:opacity-40'
const defaultAddress: DeliveryAddress = { name: '', phone: '', street: '', city: '' }
function SectionTitle({ number, title, subtitle }: { number: string; title: string; subtitle?: string }) {
  return <div className="mb-5 flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#D4AF37]/15 text-sm font-bold text-[#E5C365]">{number}</span><div><h2 className="font-display text-xl text-stone-100">{title}</h2>{subtitle && <p className="mt-1 text-xs leading-relaxed text-stone-400">{subtitle}</p>}</div></div>
}

export function PaymentPage() {
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [])
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [options, setOptions] = useState<PaymentOptions | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [address, setAddress] = useState<DeliveryAddress>(defaultAddress)
  const [addressMessage, setAddressMessage] = useState('')
  const [addressOpen, setAddressOpen] = useState(false)
  const [shippingId, setShippingId] = useState('ghn')
  const [method, setMethod] = useState<PaymentMethod>('wallet')
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  useEffect(() => {
    let active = true
    Promise.all([getSession(), getPaymentOptions()]).then(([next, available]) => {
      if (!active) return
      setSession(next); setOptions(available)
      const saved = next?.delivery?.address ?? available.address
      setAddress(saved ?? defaultAddress); setAddressOpen(!saved)
      setShippingId(next?.delivery?.shippingId ?? available.shippingOptions[0]?.id ?? '')
      setMethod(next?.receipt?.method ?? 'wallet')
    }).catch(e => { if (active) setError(getErrorMessage(e)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const deadline = session ? new Date(Math.min(Date.parse(session.expiresAt), ...session.items.flatMap(item => item.deadline ? [Date.parse(item.deadline.expires_at)] : []))).toISOString() : undefined
  const countdown = useCountdown(deadline)
  const expired = countdown?.done ?? false
  const shippingOptions = options?.shippingOptions ?? []
  const shipping = shippingOptions.find(option => option.id === shippingId) ?? { id: '', name: '', days: '', fee: 0 }
  const total = session ? session.subtotal - session.discount + session.tax + shipping.fee - session.depositCredit : 0
  const addressValid = isValidAddress(address)
  const insufficient = method === 'wallet' && total > (options?.walletBalance ?? 0)
  const methodEnabled = options?.methods.some(option => option.id === method && option.enabled) ?? false

  async function saveAddress() {
    if (lock.current) return
    lock.current = true; setBusy(true)
    try {
      await saveDeliveryAddress(address)
      setAddressMessage('Address saved to your account for your next checkout.')
      setAddressOpen(false)
    } catch (e) { setAddressMessage(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }

  async function pay() {
    if (lock.current || !session) return
    lock.current = true; setBusy(true); setError('')
    try {
      const next = await submitPayment(session.id, { address, shippingId, method, expectedTotal: total, accepted })
      setSession(next)
      if (next.status === 'paid') {
        window.dispatchEvent(new CustomEvent('nexus:cart-changed'))
        window.dispatchEvent(new CustomEvent('nexus:wallet-changed'))
      }
      if (next.status === 'paid' || next.status === 'pending') window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) { setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  function downloadReceipt() {
    if (!session?.receipt) return
    const text = ['NEXUS — PAYMENT RECEIPT (not a tax invoice)', `Reference: ${session.orderId}`, `Status: ${session.status}`, ...session.items.map(item => `${item.product_name}: ${money(item.line_total)}`), `Discount: -${money(session.discount)}`, `Deposit applied: -${money(session.depositCredit)}`, `Shipping: ${money(session.receipt.shipping)}`, `Total: ${money(session.receipt.total)}`, `Payment reference: ${session.receipt.paymentId}`].join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `${session.orderId}-receipt.txt`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const settled = session?.status === 'paid' || session?.status === 'pending'
  return <div className="min-h-screen bg-[#0A0A0A] text-stone-200"><Navbar />
    <main className="mx-auto max-w-[1360px] px-4 py-8 font-[Inter] sm:px-8 lg:py-10 [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-4 [&_:focus-visible]:outline-[#D4AF37]">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-3 text-xs"><Link to="/buyer/cart" className="text-stone-400 hover:text-[#E5C365]">CART</Link><span className="text-stone-600">/</span><span className="text-[#E5C365]">PAYMENT</span></nav>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-[10px] font-semibold uppercase tracking-[.25em] text-[#E5C365]">NEXUS · PRIVATE ACQUISITIONS</p><h1 className="font-display text-3xl text-stone-100 sm:text-4xl">Secure settlement</h1><p className="mt-3 text-sm text-stone-400">Review your lots, choose delivery, then confirm your payment.</p></div><span className="rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-4 py-2 text-xs text-[#E5C365]">Secure Nexus wallet checkout</span></div>
      {error && <div role="alert" className="mb-6 rounded-xl border border-red-400/30 bg-red-400/10 p-4 text-sm leading-relaxed text-red-200">{error}</div>}
      {loading ? <div role="status" className={panel}>Loading your checkout…</div> : !session ? <section className={`${panel} py-16 text-center`}><Icon name="shopping_bag" className="text-4xl text-[#D4AF37]" /><h2 className="mt-4 font-display text-2xl">No lots ready for payment</h2><p className="mt-3 text-sm text-stone-400">Choose your available lots in the cart before starting checkout.</p><Link className="mt-6 inline-block rounded-lg bg-[#D4AF37] px-6 py-3 font-semibold text-neutral-950" to="/buyer/cart">Return to cart</Link></section> : settled ?
        <section className={`${panel} mx-auto max-w-2xl py-10 text-center`}>
          <div className={`mx-auto grid size-16 place-items-center rounded-full ${session.status === 'paid' ? 'bg-emerald-400/10 text-emerald-300' : 'bg-[#D4AF37]/10 text-[#E5C365]'}`}><Icon name={session.status === 'paid' ? 'check_circle' : 'schedule'} className="text-4xl" /></div>
          <h2 className="mt-5 font-display text-3xl">{session.status === 'paid' ? 'Payment successful' : 'Awaiting payment confirmation'}</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-stone-400">{session.status === 'paid' ? 'Your wallet payment is complete. Your order and receipt have been saved.' : 'Your payment is pending. Check its status before attempting another payment.'}</p>
          <dl className="my-7 space-y-4 rounded-xl bg-neutral-950/50 p-5 text-sm"><div className="flex justify-between gap-4"><dt className="text-stone-400">Order reference</dt><dd className="font-mono text-[#E5C365]">{session.orderId}</dd></div><div className="flex justify-between"><dt className="text-stone-400">Lots</dt><dd>{session.items.length}</dd></div><div className="flex justify-between"><dt className="text-stone-400">Total</dt><dd className="font-semibold">{money(session.receipt?.total ?? 0)}</dd></div></dl>
          {session.status === 'paid' && <button className={primary} onClick={downloadReceipt}><Icon name="download" className="text-lg" />Download receipt</button>}
          <Link className="mt-6 inline-block text-sm text-[#E5C365] underline underline-offset-4" to="/buyer/cart">Back to cart</Link>
        </section> : <>
          <div role="status" className={`mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${expired ? 'border-red-400/30 bg-red-400/10' : 'border-[#997B28]/40 bg-[#D4AF37]/5'}`}><div className="flex items-start gap-3"><Icon name="schedule" className="text-[#E5C365]" /><div><p className="text-sm font-semibold">{expired ? 'Payment window expired' : 'Your lots have individual payment deadlines'}</p><p className="mt-1 text-xs leading-relaxed text-stone-400">{expired ? 'Return to cart to review your lots before trying again.' : 'Complete this checkout within 15 minutes and before the earliest lot deadline.'}</p></div></div><span className="whitespace-nowrap font-mono text-lg font-semibold text-[#E5C365]">{countdown ? `${String(countdown.h).padStart(2, '0')}:${String(countdown.m).padStart(2, '0')}:${String(countdown.s).padStart(2, '0')}` : '—'}</span></div>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_370px]">
            <div className="min-w-0 space-y-6">
              <section className={panel}><SectionTitle number="A" title="Won lots awaiting settlement" subtitle={`${session.items.length} selected lots · Prices carried over from your cart`} /><div className="space-y-3">{session.items.map(item => <PaymentLot key={item.cart_product_id} item={item} />)}</div><Link to="/buyer/cart" className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E5C365]"><Icon name="arrow_back" className="text-base" />Review selection in cart</Link></section>
              <section className={panel}><SectionTitle number="1" title="Shipping & delivery destination" subtitle="One delivery address for all selected lots." /><div className="rounded-xl border border-[#997B28]/60 bg-[#D4AF37]/5 p-4"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><Icon name="location_on" className="text-[#E5C365]" /><div><p className="text-sm font-semibold">{address.name || 'Recipient name'}</p><p className="mt-2 text-sm leading-relaxed text-stone-400">{address.street}<br />{address.city}<br />{address.phone}</p></div></div><button className="text-xs font-semibold text-[#E5C365] underline underline-offset-4" aria-expanded={addressOpen} onClick={() => setAddressOpen(!addressOpen)}>{addressOpen ? 'Done' : 'Edit address'}</button></div><p className="mt-4 text-[10px] uppercase tracking-wider text-[#E5C365]">Please review your delivery address before confirming</p></div>
                {addressOpen && <div className="mt-5 grid gap-4 sm:grid-cols-2">{([{ key: 'name', label: 'Recipient name', auto: 'name' }, { key: 'phone', label: 'Phone number', auto: 'tel' }, { key: 'street', label: 'Street address', auto: 'street-address' }, { key: 'city', label: 'City / province / country', auto: 'address-level2' }] as const).map(field => <label key={field.key} className="text-xs text-stone-300">{field.label}<input className={inputStyle} type={field.key === 'phone' ? 'tel' : 'text'} autoComplete={field.auto} value={address[field.key]} onChange={e => { setAddress({ ...address, [field.key]: e.target.value }); setAccepted(false); setAddressMessage('') }} required /></label>)}</div>}
                <button type="button" disabled={!addressValid || busy} onClick={() => void saveAddress()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/50 px-4 py-3 text-xs font-semibold text-[#E5C365] hover:bg-[#D4AF37]/10 disabled:opacity-40"><Icon name="save" className="text-base" />Save address for next checkout</button>
                {addressMessage && <p role="status" className="mt-3 text-xs text-[#E5C365]">{addressMessage}</p>}
                {!addressValid && <p className="mt-3 text-xs text-red-300">Enter a recipient, valid phone number and complete address.</p>}
              </section>
              <section className={panel}><SectionTitle number="2" title="Delivery service" subtitle="The displayed delivery fee is included in your total." /><fieldset className="space-y-3"><legend className="sr-only">Choose delivery service</legend>{shippingOptions.map(option => <label key={option.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${option.id === shippingId ? 'border-[#997B28] bg-[#D4AF37]/5' : 'border-white/10 hover:border-white/25'}`}><input type="radio" name="shipping" value={option.id} checked={option.id === shippingId} onChange={() => { setShippingId(option.id); setAccepted(false) }} className="accent-[#D4AF37]" /><span className="flex-1"><span className="block text-sm font-semibold">{option.name}</span><span className="mt-1 block text-xs text-stone-400">{option.days}</span></span><strong className="text-sm text-[#E5C365]">{money(option.fee)}</strong></label>)}</fieldset></section>
              <section className={panel}><SectionTitle number="3" title="Payment method" subtitle="Pay with Nexus wallet. Other providers will be available after setup." /><fieldset className="space-y-3"><legend className="sr-only">Choose payment method</legend>{([{ id: 'card', icon: 'credit_card', name: 'Visa card', description: 'Not configured yet' }, { id: 'paypal', icon: 'payments', name: 'PayPal', description: 'Not configured yet' }, { id: 'wallet', icon: 'account_balance_wallet', name: 'Nexus wallet', description: `Available balance: ${money(options?.walletBalance ?? 0)}` }, { id: 'vnpay', icon: 'qr_code_2', name: 'VNPay', description: 'Not configured yet' }] as const).map(option => <label key={option.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${method === option.id ? 'border-[#997B28] bg-[#D4AF37]/5' : 'border-white/10 hover:border-white/25'}`}><input type="radio" name="method" disabled={busy || !options?.methods.find(m => m.id === option.id)?.enabled} checked={method === option.id} onChange={() => { setMethod(option.id); setAccepted(false) }} className="mt-1 accent-[#D4AF37]" /><Icon name={option.icon} className="text-[#E5C365]" /><span><span className="block text-sm font-semibold">{option.name}</span><span className="mt-1 block text-xs leading-relaxed text-stone-400">{option.description}</span></span></label>)}</fieldset>{insufficient && <p className="mt-3 text-xs text-red-300">Insufficient wallet balance. Top up your wallet before paying.</p>}</section>

            </div>
            <aside id="payment-summary" className={`${panel} scroll-mt-24 lg:sticky lg:top-24`} aria-label="Settlement summary"><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#E5C365]">YOUR SETTLEMENT</p><h2 className="mt-2 font-display text-2xl">Payment summary</h2><p className="mt-2 text-xs text-stone-400">{session.items.length} lots selected · VND</p><div className="my-5 space-y-4 border-y border-white/10 py-5">{session.items.map(item => <div key={item.cart_product_id} className="flex justify-between gap-4 text-xs"><span className="min-w-0 text-stone-300">{item.product_name}<small className="mt-1 block text-stone-500">Lot #{item.lot_number}</small></span><span className="shrink-0 text-stone-200">{money(item.line_total)}</span></div>)}</div><dl className="space-y-4 text-xs"><div className="flex justify-between gap-3"><dt className="text-stone-400">Combined lot price</dt><dd>{money(session.subtotal)}</dd></div><div className="flex justify-between gap-3 text-emerald-300"><dt>{session.depositCredit > 0 ? 'Deposit applied' : 'Voucher'} {session.voucher && <small className="mt-1 block text-[10px]">{session.voucher}</small>}</dt><dd>−{money(session.discount + session.depositCredit)}</dd></div><div className="flex justify-between gap-3"><dt className="text-stone-400">Delivery · {shipping.name}</dt><dd>{money(shipping.fee)}</dd></div><div className="flex justify-between gap-3"><dt className="text-stone-400">Tax</dt><dd>{money(session.tax)}</dd></div></dl><div className="my-6 border-t border-white/10 pt-5"><p className="text-[10px] uppercase tracking-widest text-stone-400">TOTAL DUE NOW</p><p data-testid="payment-total" className="mt-2 font-display text-4xl text-[#E5C365]">{money(total)}</p><p className="mt-2 text-xs text-stone-500">Delivery, discounts and held deposits included.</p></div>
              <label className="mb-5 flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-stone-300"><input type="checkbox" className="mt-1 shrink-0 accent-[#D4AF37]" checked={accepted} onChange={e => setAccepted(e.target.checked)} />I have reviewed my delivery address, selected lots and total payment.</label>
              <button className={primary} disabled={busy || expired || !accepted || !addressValid || insufficient || !methodEnabled || !shipping.id} onClick={() => void pay()}><Icon name={busy ? 'hourglass_top' : 'lock'} className="text-lg" />{busy ? 'Processing…' : session.status === 'failed' ? 'Retry payment' : `Pay ${money(total)}`}</button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-stone-500">Payment is deducted from your Nexus wallet. No card details are collected.</p><Link to="/buyer/cart" className="mt-5 block text-center text-xs text-stone-400 underline underline-offset-4">Back to cart</Link>
            </aside>
          </div>
        </>}
    </main><Footer />
    {session && !settled && <div className="sticky bottom-0 z-20 flex items-center justify-between gap-4 border-t border-white/10 bg-neutral-900/95 px-4 py-3 backdrop-blur lg:hidden"><div><p className="text-[10px] text-stone-400">Total including delivery</p><strong className="text-lg text-[#E5C365]">{money(total)}</strong></div><a href="#payment-summary" className="rounded-lg bg-[#D4AF37] px-4 py-3 text-xs font-bold text-neutral-950">Review &amp; pay</a></div>}
  </div>
}


