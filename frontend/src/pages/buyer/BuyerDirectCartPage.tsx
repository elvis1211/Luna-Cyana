import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnPrimary } from '../../components/buyer/buyerStyles'
import { ShipAddressPicker } from '../../components/buyer/ShipAddressPicker'
import { newKey } from '../../components/buyer/room/roomUtils'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { directOrderService } from '../../services/directOrderService'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { notifyWalletChanged } from '../../components/buyer/buyerShell'
import { PayMethodPicker, PendingHoldNotice } from '../../components/buyer/DirectPayParts'
import { isPendingHold, notifyDirectCartChanged, useWalletBalance, walletShort } from '../../components/buyer/directPay'
import { buyerDirectOrderHref } from '../../utils/directOrderPaths'
import type { CartQuote, CheckoutGroup, DirectCart, PayMethod, ShipAddress } from '../../types/directOrder'

const ISSUE_LABEL = { NOT_FOR_SALE: 'Ngừng bán', OUT_OF_STOCK: 'Không đủ hàng', MISSING_PARCEL_DATA: 'Người bán chưa cập nhật số đo đóng gói, chưa mua được' } as const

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
  // Phí ship tự báo khi có địa chỉ (không cần bấm "Tính phí"); gắn với địa chỉ + giỏ đã dùng để báo giá
  const [quoted, setQuoted] = useState<{ key: string; quote?: CartQuote; error?: unknown } | null>(null)
  const [retry, setRetry] = useState(0)
  const [hold, setHold] = useState<ApiError | null>(null)
  const balance = useWalletBalance()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [placed, setPlaced] = useState<CheckoutGroup | null>(null)
  const [key, setKey] = useState(newKey)

  useEffect(() => {
    directOrderService.cart().then(setCart).catch((e) => setError(getErrorMessage(e)))
  }, [])

  const blocked = cart?.sellers.some((s) => s.items.some((i) => !i.purchasable)) ?? false
  const hasItems = cart?.sellers.some((s) => s.items.length > 0) ?? false
  const quoteKey = address && cart && hasItems && !blocked ? JSON.stringify([address, cart]) : null
  const quote = quoted?.key === quoteKey ? (quoted?.quote ?? null) : null
  const quoteFailure = quoted?.key === quoteKey ? quoted?.error : undefined
  const quoteHold = isPendingHold(quoteFailure) ? quoteFailure : null
  const quoteError = quoteFailure !== undefined && !quoteHold ? getErrorMessage(quoteFailure) : undefined
  const shownHold = hold ?? quoteHold
  const quoting = quoteKey !== null && quoted?.key !== quoteKey

  useEffect(() => {
    if (!quoteKey || !address) return
    let alive = true
    directOrderService.cartQuote([], address)
      .then((q) => { if (alive) { setQuoted({ key: quoteKey, quote: q }); setKey(newKey()) } })
      .catch((e) => { if (alive) setQuoted({ key: quoteKey, error: e }) })
    return () => { alive = false }
  }, [quoteKey, address, retry])

  const mutate = async (fn: () => Promise<DirectCart>) => {
    setBusy(true)
    setError('')
    try {
      const next = await fn()
      setCart(next)
      notifyDirectCartChanged(next.item_count)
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
      if (method === 'WALLET') notifyWalletChanged()
      notifyDirectCartChanged() // các sản phẩm đã đặt rời khỏi giỏ: header tải lại số
      setPlaced(g)
    } catch (e) {
      if (isPendingHold(e)) setHold(e)
      else setError(getErrorMessage(e))
      // Hết hàng / tổng tiền đổi: báo giá lại thay vì giữ con số cũ
      if (e instanceof ApiError && e.status === 409) setRetry((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  if (placed) {
    return (
      <div className="flex flex-col gap-4">
        <Banner tone="ok" icon="task_alt" title={`Đã đặt ${placed.orders.length} đơn`}>
          Mỗi người bán xác nhận đơn của mình trong 1 giờ.{' '}
          {placed.payment_method === 'WALLET' ? 'Đã trừ Ví Luna Cyana; huỷ đơn nào thì tiền đơn đó hoàn về ví.' : 'Bạn thanh toán từng đơn khi nhận hàng (COD).'}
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
          <ShipAddressPicker value={address} onChange={setAddress} />
        </div>
        <PayMethodPicker
          name="cart-pay"
          value={method}
          onChange={(m) => { setMethod(m); setKey(newKey()) }}
          balance={balance}
          total={quote?.total_amount ?? null}
          vnpayHint="Trả một lần cho cả giỏ; hàng được giữ 15 phút trong lúc thanh toán."
          codHint="Trả riêng từng đơn cho nhân viên GHN khi nhận."
        />
        {blocked && <Banner tone="alert" icon="error">Có sản phẩm ngừng bán hoặc không đủ hàng. Bỏ hoặc giảm số lượng trước khi thanh toán.</Banner>}
        {quote ? (
          <div className="flex flex-col gap-1.5 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm">
            <div className="flex justify-between"><span className="text-luna-body">Số đơn sẽ tạo</span><span className="luna-num font-semibold text-luna-text">{quote.order_count}</span></div>
            <div className="flex justify-between"><span className="text-luna-body">Phí ship (tổng các đơn)</span><span className="luna-num font-semibold text-luna-text">{money(quote.orders.reduce((s, o) => s + o.shipping_fee, 0))}</span></div>
            {quote.outstanding_debt > 0 && <div className="flex justify-between"><span className="text-luna-body">Nợ phí ship hoàn lần trước</span><span className="luna-num font-semibold text-luna-danger">{money(quote.outstanding_debt)}</span></div>}
            <div className="flex justify-between border-t border-luna-line/60 pt-1.5"><span className="font-semibold text-luna-text">Tổng thanh toán</span><span className="luna-num text-lg font-bold text-luna-primary">{money(quote.total_amount)}</span></div>
          </div>
        ) : quoting ? (
          <p role="status" className="flex items-center gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm text-luna-body">
            <Icon name="progress_activity" className="animate-spin text-base" />Đang tính phí vận chuyển…
          </p>
        ) : quoteError ? (
          <div role="alert" className="flex flex-col gap-2 rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">
            <p>{quoteError}</p>
            <button type="button" onClick={() => setRetry((n) => n + 1)} className="self-start font-semibold underline">Thử lại</button>
          </div>
        ) : !address && hasItems ? (
          <p className="rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm text-luna-body">Chọn địa chỉ giao hàng để xem phí vận chuyển.</p>
        ) : null}
        {shownHold && <PendingHoldNotice error={shownHold} onCancelled={() => { setHold(null); setKey(newKey()); setRetry((n) => n + 1) }} />}
        <button type="button" onClick={() => void checkout()} disabled={!quote || busy || blocked || walletShort(method, balance, quote?.total_amount)} className={`${btnPrimary} w-full !py-3.5 !text-sm`}>
          {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="shopping_bag" className="text-lg" />}
          {method === 'VNPAY' ? 'Thanh toán VNPAY' : method === 'WALLET' ? 'Thanh toán bằng Ví Luna Cyana' : 'Đặt hàng (COD)'}
        </button>
        <p className="text-xs leading-relaxed text-luna-body">VNPAY giữ hàng 15 phút. Mỗi người bán xác nhận đơn trong 1 giờ; huỷ hoặc hoàn tiền được tính riêng theo từng đơn.</p>
        {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">{error}</p>}
      </aside>
    </div>
  )
}
