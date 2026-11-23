import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { ShipAddressPicker } from '../../components/buyer/ShipAddressPicker'
import { newKey } from '../../components/buyer/room/roomUtils'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { directOrderService } from '../../services/directOrderService'
import { getErrorMessage } from '../../services/apiError'
import { buyerDirectOrderHref } from '../../utils/directOrderPaths'
import type { CartQuote, CheckoutGroup, DirectCart, PayMethod, ShipAddress } from '../../types/directOrder'

const ISSUE_LABEL = { NOT_FOR_SALE: 'Ngừng bán', OUT_OF_STOCK: 'Không đủ hàng' } as const

/**
 * Giỏ hàng Mua trên sàn nhiều người bán (v0.8 mục 4.1, BR-CART-01). Thanh toán tách một đơn cho mỗi người bán (phí ship riêng),
 * VNPAY trả một lần cho cả giỏ; COD thu riêng từng đơn khi GHN giao. Giỏ lô đấu giá đã thắng vẫn ở /buyer/cart.
 */
export function BuyerDirectCartPage() {
  return (
    <BuyerLayout title="Giỏ hàng Mua trên sàn">
      <PageHeader trail={['Mua trên sàn', 'Giỏ hàng']} title="Giỏ hàng" text="Gom sản phẩm của nhiều người bán; mỗi người bán sẽ thành một đơn riêng khi thanh toán." />
      <Cart />
    </BuyerLayout>
  )
}

function Cart() {
  const [cart, setCart] = useState<DirectCart | null>(null)
  const [address, setAddress] = useState<ShipAddress | null>(null)
  const [method, setMethod] = useState<PayMethod>('VNPAY')
  const [quote, setQuote] = useState<CartQuote | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [placed, setPlaced] = useState<CheckoutGroup | null>(null)
  const [key, setKey] = useState(newKey)

  useEffect(() => {
    directOrderService.cart().then(setCart).catch((e) => setError(getErrorMessage(e)))
  }, [])

  const blocked = cart?.sellers.some((s) => s.items.some((i) => !i.purchasable)) ?? false

  const mutate = async (fn: () => Promise<DirectCart>) => {
    setBusy(true)
    setError('')
    try {
      setCart(await fn())
      setQuote(null)
      setKey(newKey())
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const getQuote = async () => {
    if (!address) return
    setBusy(true)
    setError('')
    try {
      setQuote(await directOrderService.cartQuote([], address))
      setKey(newKey())
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const checkout = async () => {
    if (!address || !quote) return
    setBusy(true)
    setError('')
    try {
      const g = await directOrderService.cartCheckout({ items: [], address, method, expectedTotal: quote.total_amount }, key)
      if (g.payment_url) {
        window.location.assign(g.payment_url)
        return
      }
      setPlaced(g)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (placed) {
    return (
      <div className="flex flex-col gap-4">
        <Banner tone="ok" icon="task_alt" title={`Đã đặt ${placed.orders.length} đơn`}>
          Mỗi người bán xác nhận đơn của mình trong 1 giờ. Bạn thanh toán từng đơn khi nhận hàng (COD).
        </Banner>
        <ul className="flex flex-col gap-2">
          {placed.orders.map((o) => (
            <li key={o.order_id}>
              <Link to={buyerDirectOrderHref(o.order_id)} className="flex items-center justify-between gap-3 rounded-luna border border-luna-line bg-luna-elevated/50 p-4 hover:border-luna-primary/50">
                <span className="luna-num text-sm text-luna-text">{o.order_id} · {o.items.length} sản phẩm</span>
                <span className="luna-num font-semibold text-luna-primary">{money(o.total_amount ?? o.subtotal_amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  if (!cart) {
    return error ? <p role="alert" className="text-sm text-luna-danger">{error}</p> : <div className="h-64 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  }
  if (cart.sellers.length === 0) {
    return (
      <EmptyBlock icon="shopping_cart" title="Giỏ hàng đang trống" text="Thêm sản phẩm từ trang Mua trên sàn để thanh toán một lần cho nhiều người bán.">
        <Link to="/buyer/mua-tren-san" className={btnPrimary}>Mua trên sàn</Link>
      </EmptyBlock>
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7">
        {cart.sellers.map((g) => {
          const q = quote?.orders.find((o) => o.seller_id === g.seller_id)
          return (
            <section key={g.seller_id ?? 'unknown'} className="rounded-luna border border-luna-line bg-luna-elevated/50 p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="storefront" className="text-lg text-luna-primary" />{g.seller_name ?? 'Người bán'}</h2>
                <Pill tone="mute">1 đơn riêng</Pill>
              </div>
              <ul className="mt-3 divide-y divide-luna-line/60">
                {g.items.map((it) => (
                  <li key={it.product_id} className="flex items-center gap-3 py-3">
                    <span className="size-14 shrink-0 overflow-hidden rounded-luna-sm"><FallbackImg src={it.image_url} categoryName="" alt={it.product_name} /></span>
                    <div className="min-w-0 flex-1">
                      <Link to={`/buyer/mua-tren-san/${encodeURIComponent(it.product_id)}`} className="block truncate text-sm font-semibold text-luna-text hover:text-luna-primary">{it.product_name}</Link>
                      <span className="luna-num text-xs text-luna-body">{money(it.unit_price)} · còn {it.available}</span>
                      {it.issue && <span className="ml-2"><Pill tone="alert">{ISSUE_LABEL[it.issue]}</Pill></span>}
                    </div>
                    <div className="flex items-center rounded-full border border-luna-line">
                      <button type="button" aria-label="Giảm" disabled={busy} onClick={() => void mutate(() => directOrderService.updateCartItem(it.product_id, it.quantity - 1))} className="px-2 py-1 text-luna-body"><Icon name="remove" className="text-sm" /></button>
                      <span className="luna-num w-8 text-center text-sm font-semibold text-luna-text">{it.quantity}</span>
                      <button type="button" aria-label="Tăng" disabled={busy || it.quantity >= it.available} onClick={() => void mutate(() => directOrderService.updateCartItem(it.product_id, it.quantity + 1))} className="px-2 py-1 text-luna-body disabled:opacity-40"><Icon name="add" className="text-sm" /></button>
                    </div>
                    <button type="button" aria-label="Bỏ khỏi giỏ" disabled={busy} onClick={() => void mutate(() => directOrderService.removeCartItem(it.product_id))} className="text-luna-body hover:text-luna-danger"><Icon name="delete" className="text-lg" /></button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-col gap-1 border-t border-luna-line/60 pt-2 text-sm">
                <div className="flex justify-between"><span className="text-luna-body">Tiền hàng</span><span className="luna-num font-semibold text-luna-text">{money(g.subtotal)}</span></div>
                {q && <div className="flex justify-between"><span className="text-luna-body">Phí ship GHN của đơn này</span><span className="luna-num font-semibold text-luna-text">{money(q.shipping_fee)}</span></div>}
              </div>
            </section>
          )
        })}
      </div>

      <aside className="flex flex-col gap-4 rounded-luna border border-luna-primary/30 bg-luna-elevated/60 p-5 lg:sticky lg:top-24 lg:col-span-5">
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Giao tới</span>
          <ShipAddressPicker value={address} onChange={(a) => { setAddress(a); setQuote(null) }} />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-luna-body">Thanh toán</legend>
          {([['VNPAY', 'VNPAY: trả một lần cho cả giỏ'], ['COD', 'COD: trả riêng từng đơn khi nhận']] as const).map(([k, t]) => (
            <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-luna-sm border p-3 text-sm ${method === k ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line'}`}>
              <input type="radio" name="cart-pay" checked={method === k} onChange={() => { setMethod(k); setKey(newKey()) }} className="size-4 accent-luna-primary" />
              <span className="font-semibold text-luna-text">{t}</span>
            </label>
          ))}
        </fieldset>
        {blocked && <Banner tone="alert" icon="error">Có sản phẩm ngừng bán hoặc không đủ hàng. Bỏ hoặc giảm số lượng trước khi thanh toán.</Banner>}
        {quote ? (
          <div className="flex flex-col gap-1.5 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm">
            <div className="flex justify-between"><span className="text-luna-body">Số đơn sẽ tạo</span><span className="luna-num font-semibold text-luna-text">{quote.order_count}</span></div>
            <div className="flex justify-between"><span className="text-luna-body">Phí ship (tổng các đơn)</span><span className="luna-num font-semibold text-luna-text">{money(quote.orders.reduce((s, o) => s + o.shipping_fee, 0))}</span></div>
            {quote.outstanding_debt > 0 && <div className="flex justify-between"><span className="text-luna-body">Nợ phí ship hoàn lần trước</span><span className="luna-num font-semibold text-luna-danger">{money(quote.outstanding_debt)}</span></div>}
            <div className="flex justify-between border-t border-luna-line/60 pt-1.5"><span className="font-semibold text-luna-text">Tổng thanh toán</span><span className="luna-num text-lg font-bold text-luna-primary">{money(quote.total_amount)}</span></div>
          </div>
        ) : (
          <button type="button" onClick={() => void getQuote()} disabled={!address || busy || blocked} className={`${btnGhost} w-full`}><Icon name="calculate" className="text-base" />Tính phí vận chuyển</button>
        )}
        <button type="button" onClick={() => void checkout()} disabled={!quote || busy || blocked} className={`${btnPrimary} w-full !py-3.5 !text-sm`}>
          {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="shopping_bag" className="text-lg" />}
          {method === 'VNPAY' ? 'Thanh toán VNPAY' : 'Đặt hàng (COD)'}
        </button>
        <p className="text-xs leading-relaxed text-luna-body">VNPAY giữ hàng 15 phút. Mỗi người bán xác nhận đơn trong 1 giờ; huỷ hoặc hoàn tiền được tính riêng theo từng đơn.</p>
        {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">{error}</p>}
      </aside>
    </div>
  )
}
