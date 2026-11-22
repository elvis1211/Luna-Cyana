import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../../components/layout/Navbar'
import { Icon } from '../../components/common/Icon'
import { PaymentMethodOption } from '../../components/payment/PaymentMethodOption'
import { GhnAddressFields } from '../../components/payment/GhnAddressFields'
import { PaymentLot } from '../../components/payment/PaymentLot'
import { paymentMoney as money } from '../../utils/paymentFormat'
import { useCountdown } from '../../hooks/useCountdown'
import { getErrorMessage } from '../../services/apiError'
import { addressService } from '../../services/addressService'
import { canSaveToBook, deliveryToPayload, isValidAddress, sameDeliveryAddress, savedToDelivery } from '../../utils/address'
import { getPaymentOptions, getSession, submitPayment, getGhnQuote, getCheckoutStatus, getShipment, applyPaymentVoucher, removePaymentVoucher } from '../../services/paymentService'
import type { SavedAddress } from '../../types/address'
import type { CheckoutSession, DeliveryAddress, PaymentMethod, PaymentOptions } from '../../types/payment'

const panel = 'rounded-2xl border border-white/10 bg-luna-card p-5 sm:p-6'
const inputStyle = 'mt-2 w-full rounded-lg border border-white/15 bg-luna-input px-3 py-3 text-sm text-luna-input-ink outline-none placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:ring-2 focus:ring-luna-primary/40'
const primary = 'nx-gold flex w-full items-center justify-center gap-2 rounded-lg bg-luna-primary px-5 py-4 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:cursor-not-allowed disabled:opacity-40'
const defaultAddress: DeliveryAddress = { name: '', phone: '', street: '', city: '', district: '', ward: '' }
function SectionTitle({ number, title, subtitle }: { number: string; title: string; subtitle?: string }) {
  return <div className="mb-5 flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-luna-primary-hover/15 text-sm font-bold text-luna-primary-soft">{number}</span><div><h2 className="font-display text-xl text-luna-text">{title}</h2>{subtitle && <p className="mt-1 text-xs leading-relaxed text-luna-muted">{subtitle}</p>}</div></div>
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
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([])
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null)
  // Địa chỉ trong sổ mà bản đang chỉnh sửa xuất phát từ đó (giữ lại cả khi người dùng đã sửa chữ) để lưu đè thay vì tạo mới.
  const [sourceAddressId, setSourceAddressId] = useState<string | null>(null)
  const [shippingId, setShippingId] = useState('ghn')
  const [method, setMethod] = useState<PaymentMethod>('wallet')
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [quoteAddress, setQuoteAddress] = useState('')
  const [shipment, setShipment] = useState('')
  const [voucherCode, setVoucherCode] = useState('')
  const lock = useRef(false)
  useEffect(() => {
    let active = true
    // Sổ địa chỉ lỗi không được chặn checkout: người mua vẫn nhập địa chỉ tay được.
    const loadBook = addressService.listAddresses().catch(() => [] as SavedAddress[])
    Promise.all([getSession(), getPaymentOptions(), loadBook]).then(([next, available, book]) => {
      if (!active) return
      setSession(next); setOptions(available)
      const bookDefault = book.find(row => row.is_default) ?? book[0]
      const saved = next?.delivery?.address ?? (bookDefault ? savedToDelivery(bookDefault) : available.address)
      setSavedAddresses(book)
      // Phiên checkout đã có địa chỉ (ví dụ sau khi báo giá GHN): tìm địa chỉ tương ứng trong sổ để vẫn sửa/lưu đè được.
      const sessionAddress = next?.delivery?.address
      const initial = sessionAddress ? book.find(row => sameDeliveryAddress(savedToDelivery(row), sessionAddress)) : bookDefault
      setSelectedAddressId(initial?.address_id ?? null)
      setSourceAddressId(initial?.address_id ?? null)
      setAddress(saved ?? defaultAddress); setAddressOpen(!saved || !saved.district || !saved.ward)
      setShippingId(next?.delivery?.shippingId ?? available.shippingOptions[0]?.id ?? '')
      setMethod(next?.receipt?.method ?? 'wallet')
    }).catch(e => { if (active) setError(getErrorMessage(e)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (session?.status !== 'pending') return
    let active = true
    const refresh = () => { void getCheckoutStatus(session.id).then(next => {
      if (!active) return
      setSession(next)
      if (next.status === 'paid') {
        window.dispatchEvent(new CustomEvent('nexus:cart-changed'))
        window.dispatchEvent(new CustomEvent('nexus:wallet-changed'))
      }
    }).catch(e => { if (active) setError(getErrorMessage(e)) }) }
    const interval = window.setInterval(refresh, 5000)
    window.addEventListener('focus', refresh)
    return () => { active = false; clearInterval(interval); window.removeEventListener('focus', refresh) }
  }, [session?.id, session?.status])
  useEffect(() => {
    if (session?.status !== 'paid' || session.delivery?.shippingId !== 'ghn') return
    let active = true
    const refresh = () => { void getShipment(session.id).then(rows => {
      if (!active || !rows[0]) return
      // One row per vault parcel; prefix with the vault only when the order ships in several parcels.
      setShipment(rows.map(row => {
        const state = row.tracking_number ? `GHN tracking: ${row.tracking_number}` : row.last_error ?? 'Preparing your GHN shipment…'
        return rows.length > 1 && row.warehouse_name ? `${row.warehouse_name} — ${state}` : state
      }).join('\n'))
    }).catch(e => { if (active) setShipment(getErrorMessage(e)) }) }
    refresh(); const interval = setInterval(refresh, 15000)
    return () => { active = false; clearInterval(interval) }
  }, [session?.id, session?.status, session?.delivery?.shippingId])
  const deadline = session ? new Date(Math.min(Date.parse(session.expiresAt), ...session.items.flatMap(item => item.deadline ? [Date.parse(item.deadline.expires_at)] : []))).toISOString() : undefined
  const countdown = useCountdown(deadline)
  const expired = countdown?.done ?? false
  const shippingOptions = options?.shippingOptions.filter(option => option.enabled !== false) ?? []
  const shipping = shippingOptions.find(option => option.id === shippingId) ?? { id: '', name: '', days: '', fee: 0 }
  const total = session ? session.subtotal - session.discount + session.tax + (shipping.fee ?? 0) - session.depositCredit : 0
  const quoteValid = shippingId !== 'ghn' || (shipping.fee !== null && quoteAddress === JSON.stringify(address))
  const addressValid = isValidAddress(address)
  const insufficient = method === 'wallet' && total > (options?.walletBalance ?? 0)
  const methodEnabled = options?.methods.some(option => option.id === method && option.enabled) ?? false

  async function voucher(remove = false) {
    if (lock.current || !session) return
    lock.current = true; setBusy(true); setError(''); setAccepted(false)
    try {
      const next = remove ? await removePaymentVoucher(session.id) : await applyPaymentVoucher(session.id, voucherCode.trim())
      setSession(next); setVoucherCode('')
    } catch (e) { setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }

  async function quoteDelivery() {
    if (lock.current || !session) return
    lock.current = true; setBusy(true); setError(''); setAccepted(false)
    const requestedAddress = JSON.stringify(address)
    try {
      const quote = await getGhnQuote(session.id, address)
      setOptions(current => current ? { ...current, shippingOptions: current.shippingOptions.map(option => option.id === 'ghn' ? quote : option) } : current)
      setQuoteAddress(requestedAddress)
    } catch (e) { setQuoteAddress(''); setError(getErrorMessage(e)) }
    finally { lock.current = false; setBusy(false) }
  }

  function selectSavedAddress(row: SavedAddress) {
    // Old saved addresses may lack district/ward; keep the GHN fields open so the buyer can complete them.
    setSelectedAddressId(row.address_id); setSourceAddressId(row.address_id); setAddress(savedToDelivery(row)); setAddressOpen(!row.district || !row.ward); setAccepted(false); setAddressMessage('')
  }
  function useNewAddress() {
    setSelectedAddressId(null); setSourceAddressId(null); setAddress(defaultAddress); setAddressOpen(true); setAccepted(false); setAddressMessage('')
  }

  // mode 'update': ghi đè địa chỉ đang sửa trong sổ; 'create': lưu thành địa chỉ mới.
  async function saveAddress(mode: 'update' | 'create') {
    if (lock.current) return
    lock.current = true; setBusy(true)
    try {
      const source = savedAddresses.find(row => row.address_id === sourceAddressId)
      const saved = mode === 'update' && source
        ? await addressService.updateAddress(source.address_id, deliveryToPayload(address, source.is_default))
        : await addressService.createAddress(deliveryToPayload(address, savedAddresses.length === 0))
      setSavedAddresses(await addressService.listAddresses())
      setSelectedAddressId(saved.address_id); setSourceAddressId(saved.address_id)
      setAddressMessage(mode === 'update' && source ? 'Address updated in your address book.' : 'Address saved to your address book.')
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
      if (next.status === 'pending' && next.paymentUrl) { window.location.assign(next.paymentUrl); return }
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
    const text = ['NEXUS — PAYMENT RECEIPT (not a tax invoice)', `Reference: ${session.orderId}`, `Status: ${session.status}`, ...session.items.map(item => `${item.product_name}: ${money(item.line_total)}`), `Discount: -${money(session.discount)}`, `Deposit applied: -${money(session.depositCredit)}`, `VAT 10%: ${money(session.tax)}`, `Shipping: ${money(session.receipt.shipping)}`, `Total: ${money(session.receipt.total)}`, `Payment reference: ${session.receipt.paymentId}`].join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `${session.orderId}-receipt.txt`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const settled = session?.status === 'paid' || session?.status === 'pending'
 return <div className="min-h-screen text-luna-text"><Navbar />
    <main className="mx-auto max-w-[1360px] px-4 py-8 font-sans sm:px-8 lg:py-10 [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-4 [&_:focus-visible]:outline-[#5fcbd6]">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-3 text-xs"><Link to="/buyer/cart" className="text-luna-muted hover:text-luna-primary-soft">CART</Link><span className="text-luna-line">/</span><span className="text-luna-primary-soft">PAYMENT</span></nav>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><h1 className="font-display text-3xl text-luna-text sm:text-4xl">Payment</h1><p className="mt-3 text-sm text-luna-muted">Review your lots, choose delivery, then confirm your payment.</p></div></div>
      {error && <div role="alert" className="mb-6 rounded-xl border border-luna-danger/30 bg-luna-danger/10 p-4 text-sm leading-relaxed text-luna-danger">{error}</div>}
      {session?.status === 'failed' && <div role="alert" className="mb-6 rounded-xl border border-luna-danger/30 bg-luna-danger/10 p-4 text-sm text-luna-danger">Payment was not completed. <Link className="underline" to="/buyer/cart">Return to cart to start a new checkout.</Link></div>}
      {loading ? <div role="status" className={panel}>Loading your checkout…</div> : !session ? <section className={`${panel} py-16 text-center`}><Icon name="shopping_bag" className="text-4xl text-luna-primary-hover" /><h2 className="mt-4 font-display text-2xl">No lots ready for payment</h2><p className="mt-3 text-sm text-luna-muted">Choose your available lots in the cart before starting checkout.</p><Link className="nx-gold mt-6 inline-block rounded-lg bg-luna-primary-hover px-6 py-3 font-semibold text-luna-on-primary" to="/buyer/cart">Return to cart</Link></section> : settled ?
        <section className={`${panel} mx-auto max-w-2xl py-10 text-center`}>
          <div className={`mx-auto grid size-16 place-items-center rounded-full ${session.status === 'paid' ? 'bg-luna-success/10 text-luna-success' : 'bg-luna-primary-hover/10 text-luna-primary-soft'}`}><Icon name={session.status === 'paid' ? 'check_circle' : 'schedule'} className="text-4xl" /></div>
          <h2 className="mt-5 font-display text-3xl">{session.status === 'paid' ? 'Payment successful' : 'Awaiting payment confirmation'}</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-luna-muted">{session.status === 'paid' ? 'Your payment is complete. Your order and receipt have been saved.' : 'Your payment is pending. Check its status before attempting another payment.'}</p>
          <dl className="my-7 space-y-4 rounded-xl bg-luna-bg/50 p-5 text-sm"><div className="flex justify-between gap-4"><dt className="text-luna-muted">Order reference</dt><dd className="font-mono text-luna-primary-soft">{session.orderId}</dd></div><div className="flex justify-between"><dt className="text-luna-muted">Lots</dt><dd>{session.items.length}</dd></div><div className="flex justify-between"><dt className="text-luna-muted">Total</dt><dd className="font-semibold">{money(session.receipt?.total ?? session.pendingTotal ?? 0)}</dd></div></dl>
          {shipment && <p role="status" className="mb-5 whitespace-pre-line text-sm text-luna-primary-soft">{shipment}</p>}
          {session.status === 'pending' && session.paymentUrl && !expired && <a className={primary} href={session.paymentUrl}>Continue to VNPay</a>}
          {session.status === 'pending' && <p className="mb-5 mt-4 text-xs text-luna-muted">Confirmation updates automatically. If you already paid, do not pay again. Contact support with the order reference if it remains pending.</p>}
          {session.status === 'paid' && <button className={primary} onClick={downloadReceipt}><Icon name="download" className="text-lg" />Download receipt</button>}
          <Link className="mt-6 inline-block text-sm text-luna-primary-soft underline underline-offset-4" to="/buyer/cart">Back to cart</Link>
        </section> : <>
          <div role="status" className={`mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${expired ? 'border-luna-danger/30 bg-luna-danger/10' : 'border-luna-danger/40 bg-luna-primary-hover/5'}`}><div className="flex items-start gap-3"><Icon name="schedule" className="text-luna-primary-soft" /><div><p className="text-sm font-semibold">{expired ? 'Payment window expired' : 'Your lots have individual payment deadlines'}</p><p className="mt-1 text-xs leading-relaxed text-luna-muted">{expired ? 'Return to cart to review your lots before trying again.' : 'Complete this checkout within 15 minutes and before the earliest lot deadline.'}</p></div></div><span className="whitespace-nowrap font-mono text-lg font-semibold text-luna-primary-soft">{countdown ? `${String(countdown.h).padStart(2, '0')}:${String(countdown.m).padStart(2, '0')}:${String(countdown.s).padStart(2, '0')}` : '—'}</span></div>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_370px]">
            <div className="min-w-0 space-y-6">
              <section className={panel}><SectionTitle number="A" title="Selected products" subtitle={`${session.items.length} selected lots · Prices carried over from your cart`} /><div className="space-y-3">{session.items.map(item => <PaymentLot key={item.cart_product_id} item={item} />)}</div><Link to="/buyer/cart" className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-luna-primary-soft"><Icon name="arrow_back" className="text-base" />Review selection in cart</Link></section>
              <section className={panel}><SectionTitle number="1" title="Delivery address" subtitle="One delivery address for all selected lots." />{savedAddresses.length > 0 && <fieldset className="mb-4 space-y-3"><legend className="sr-only">Choose a saved address</legend>{savedAddresses.map(row => <label key={row.address_id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${row.address_id === selectedAddressId ? 'border-luna-danger bg-luna-primary-hover/5' : 'border-white/10 hover:border-white/25'}`}><input type="radio" name="saved-address" checked={row.address_id === selectedAddressId} onChange={() => selectSavedAddress(row)} className="mt-1 accent-luna-primary-hover" /><span className="min-w-0 flex-1 text-sm"><span className="block font-semibold">{row.receiver_name}{row.is_default && <span className="ml-2 rounded bg-luna-primary-hover/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-luna-primary-soft">Default</span>}</span><span className="mt-1 block break-words text-xs leading-relaxed text-luna-muted">{[row.street_detail, row.ward, row.district, row.province].filter(Boolean).join(', ')} · {row.receiver_phone}</span></span></label>)}<div className="flex flex-wrap gap-4 text-xs"><button type="button" onClick={useNewAddress} className="font-semibold text-luna-primary-soft underline underline-offset-4">+ Use a different address</button><Link to="/buyer/profile" className="font-semibold text-luna-body underline underline-offset-4">Manage address book</Link></div></fieldset>}<div className="rounded-xl border border-luna-danger/60 bg-luna-primary-hover/5 p-4"><div className="flex items-start justify-between gap-3"><div className="flex gap-3"><Icon name="location_on" className="text-luna-primary-soft" /><div><p className="text-sm font-semibold">{address.name || 'Recipient name'}</p><p className="mt-2 text-sm leading-relaxed text-luna-muted">{address.street}<br />{[address.ward, address.district, address.city].filter(Boolean).join(', ')}<br />{address.phone}</p></div></div><button className="text-xs font-semibold text-luna-primary-soft underline underline-offset-4" aria-expanded={addressOpen} onClick={() => setAddressOpen(!addressOpen)}>{addressOpen ? 'Done' : 'Edit address'}</button></div><p className="mt-4 text-xs uppercase tracking-wider text-luna-primary-soft">Please review your delivery address before confirming</p></div>
                {addressOpen && <div className="mt-5 grid gap-4 sm:grid-cols-2">{([{ key: 'name', label: 'Recipient name', auto: 'name' }, { key: 'phone', label: 'Phone number', auto: 'tel' }, { key: 'street', label: 'Street address', auto: 'street-address' }] as const).map(field => <label key={field.key} className="text-xs text-luna-body">{field.label}<input className={inputStyle} type={field.key === 'phone' ? 'tel' : 'text'} autoComplete={field.auto} value={address[field.key] ?? ''} onChange={e => { setAddress({ ...address, [field.key]: e.target.value }); setSelectedAddressId(null); setAccepted(false); setAddressMessage('') }} required /></label>)}<GhnAddressFields address={address} onChange={next => { setAddress(next); setSelectedAddressId(null); setAccepted(false); setAddressMessage('') }} /></div>}
                {selectedAddressId === null && <div className="flex flex-wrap gap-3">{sourceAddressId !== null && savedAddresses.some(row => row.address_id === sourceAddressId) && <button type="button" disabled={!canSaveToBook(address) || busy} onClick={() => void saveAddress('update')} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-luna-primary-hover/50 px-4 py-3 text-xs font-semibold text-luna-primary-soft hover:bg-luna-primary-hover/10 disabled:opacity-40"><Icon name="save" className="text-base" />Save changes to this address</button>}<button type="button" disabled={!canSaveToBook(address) || busy || savedAddresses.length >= 10} onClick={() => void saveAddress('create')} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-luna-primary-hover/50 px-4 py-3 text-xs font-semibold text-luna-primary-soft hover:bg-luna-primary-hover/10 disabled:opacity-40"><Icon name="save" className="text-base" />{sourceAddressId !== null && savedAddresses.some(row => row.address_id === sourceAddressId) ? 'Save as new address' : 'Save to my address book'}</button></div>}
                {addressMessage && <p role="status" className="mt-3 text-xs text-luna-primary-soft">{addressMessage}</p>}
                {!addressValid && <p className="mt-3 text-xs text-luna-danger">Enter a recipient, valid phone number and complete address.</p>}
              </section>
              <section className={panel}><SectionTitle number="2" title="Delivery service" subtitle="The displayed delivery fee is included in your total." /><fieldset className="space-y-3"><legend className="sr-only">Choose delivery service</legend>{shippingOptions.map(option => <label key={option.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${option.id === shippingId ? 'border-luna-danger bg-luna-primary-hover/5' : 'border-white/10 hover:border-white/25'}`}><input type="radio" name="shipping" value={option.id} checked={option.id === shippingId} onChange={() => { setShippingId(option.id); setAccepted(false) }} className="accent-luna-primary-hover" /><span className="flex-1"><span className="block text-sm font-semibold">{option.name}</span><span className="mt-1 block text-xs text-luna-muted">{option.days}</span>{(option.parcels?.length ?? 0) > 1 && <span className="mt-2 block space-y-1">{option.parcels!.map(parcel => <span key={parcel.warehouse} className="flex justify-between gap-3 text-xs text-luna-body"><span className="min-w-0 truncate">{parcel.warehouse}</span><span className="shrink-0">{money(parcel.fee)}</span></span>)}</span>}</span><strong className="text-sm text-luna-primary-soft">{option.fee === null ? 'Get quote' : money(option.fee)}</strong></label>)}</fieldset>{!shippingOptions.length && <p role="status" className="mt-3 text-sm text-luna-primary-soft">GHN delivery is not configured yet. Please contact support before paying.</p>}{shippingId === 'ghn' && shippingOptions.length > 0 && <div className="mt-4"><button className={primary} disabled={busy || !addressValid || !address.district?.trim() || !address.ward?.trim() || expired} onClick={() => void quoteDelivery()}>Get GHN delivery fee</button><p className="mt-2 text-xs text-luna-muted">Enter district and ward, then request a quote. Refresh after changing your address or after 5 minutes.</p></div>}</section>
              <section className={panel}><SectionTitle number="3" title="Payment method" /><fieldset className="space-y-3"><legend className="sr-only">Choose payment method</legend>{([{ id: 'card', icon: 'credit_card', name: 'Visa card', description: 'Pay with your Visa card.' }, { id: 'paypal', icon: 'payments', name: 'PayPal', description: 'Pay with your PayPal account.' }, { id: 'wallet', icon: 'account_balance_wallet', name: 'Nexus wallet', description: `Available balance: ${money(options?.walletBalance ?? 0)}` }, { id: 'vnpay', icon: 'qr_code_2', name: 'VNPay', description: 'Continue to VNPay to complete your payment.' }] as const).map(option => <PaymentMethodOption key={option.id} {...option} group="method" enabled={options?.methods.some(m => m.id === option.id && m.enabled) ?? false} selected={method === option.id} busy={busy} onSelect={() => { setMethod(option.id); setAccepted(false) }} />)}</fieldset><Link className="mt-4 inline-block text-xs text-luna-primary-soft underline" to="/buyer/wallet">My wallet / Top up</Link>{insufficient && <p className="mt-3 text-xs text-luna-danger">Insufficient wallet balance. <Link className="underline" to="/buyer/wallet">Top up your wallet</Link> before paying.</p>}</section>

            </div>
            <aside id="payment-summary" className={`${panel} scroll-mt-24 lg:sticky lg:top-24`} aria-label="Settlement summary"><p className="text-xs font-semibold uppercase tracking-[.2em] text-luna-primary-soft">ORDER SUMMARY</p><h2 className="mt-2 font-display text-2xl">Payment summary</h2><p className="mt-2 text-xs text-luna-muted">{session.items.length} lots selected · VND</p><div className="my-5 space-y-4 border-y border-white/10 py-5">{session.items.map(item => <div key={item.cart_product_id} className="flex justify-between gap-4 text-xs"><span className="min-w-0 text-luna-body">{item.product_name}<small className="mt-1 block text-luna-muted">Lot #{item.lot_number}</small></span><span className="shrink-0 text-luna-text">{money(item.line_total)}</span></div>)}</div><form className="mb-5" onSubmit={e => { e.preventDefault(); void voucher() }}><label htmlFor="payment-voucher" className="text-xs text-luna-body">Voucher code</label><div className="mt-2 flex gap-2"><input id="payment-voucher" maxLength={40} value={voucherCode} disabled={busy || !!session.voucher || expired} onChange={e => setVoucherCode(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-white/15 bg-luna-input px-3 py-2 text-sm" placeholder="Enter voucher code" />{session.voucher ? <button type="button" disabled={busy || expired} onClick={() => void voucher(true)} className="text-xs text-luna-primary-soft disabled:opacity-40">Remove</button> : <button disabled={busy || expired || !voucherCode.trim()} className="text-xs text-luna-primary-soft disabled:opacity-40">Apply</button>}</div></form><dl className="space-y-4 text-xs"><div className="flex justify-between gap-3"><dt className="text-luna-muted">Subtotal</dt><dd>{money(session.subtotal)}</dd></div><div className="flex justify-between gap-3 text-luna-success"><dt>Voucher {session.voucher && <small className="block">{session.voucher}</small>}</dt><dd>−{money(session.discount)}</dd></div>{session.depositCredit > 0 && <div className="flex justify-between gap-3 text-luna-success"><dt>Deposit applied</dt><dd>−{money(session.depositCredit)}</dd></div>}<div className="flex justify-between gap-3"><dt className="text-luna-muted">Delivery · {shipping.name}</dt><dd>{shipping.fee === null || !quoteValid ? 'Request quote' : money(shipping.fee)}</dd></div><div className="flex justify-between gap-3"><dt className="text-luna-muted">VAT 10%</dt><dd>{money(session.tax)}</dd></div></dl><div className="my-6 border-t border-white/10 pt-5"><p className="text-xs uppercase tracking-widest text-luna-muted">TOTAL DUE NOW</p><p data-testid="payment-total" className="mt-2 font-display text-4xl text-luna-primary-soft">{quoteValid && shipping.fee !== null ? money(total) : 'Awaiting delivery fee'}</p><p className="mt-2 text-xs text-luna-muted">Delivery, discounts and held deposits included.</p></div>
              <label className="mb-5 flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-luna-body"><input type="checkbox" className="mt-1 shrink-0 accent-luna-primary-hover" checked={accepted} onChange={e => setAccepted(e.target.checked)} />I have reviewed my delivery address, selected lots and total payment.</label>
              <button className={primary} disabled={busy || expired || !accepted || !addressValid || insufficient || total < 0 || !methodEnabled || !shipping.id || !quoteValid || shipping.fee === null || session.status === 'failed'} onClick={() => void pay()}><Icon name={busy ? 'hourglass_top' : 'lock'} className="text-lg" />{busy ? 'Processing…' : session.status === 'failed' ? 'Return to cart to retry' : `Pay ${money(total)}`}</button>
              <p className="mt-3 text-center text-xs leading-relaxed text-luna-muted">{method === 'vnpay' ? 'You will continue to VNPay. Payment is confirmed by the server, not by the return page.' : 'Payment is deducted from your Nexus wallet. No card details are collected.'}</p><Link to="/buyer/cart" className="mt-5 block text-center text-xs text-luna-muted underline underline-offset-4">Back to cart</Link>
            </aside>
          </div>
        </>}
    </main>
    {session && !settled && <div className="sticky bottom-0 z-20 flex items-center justify-between gap-4 border-t border-white/10 bg-luna-surface/95 px-4 py-3 backdrop-blur lg:hidden"><div><p className="text-xs text-luna-muted">Total including delivery</p><strong className="text-lg text-luna-primary-soft">{money(total)}</strong></div><a href="#payment-summary" className="nx-gold rounded-lg bg-luna-primary-hover px-4 py-3 text-xs font-bold text-luna-on-primary">Review &amp; pay</a></div>}
  </div>
}