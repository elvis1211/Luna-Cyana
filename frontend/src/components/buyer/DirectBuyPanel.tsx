import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { directOrderService } from '../../services/directOrderService'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { money } from '../guest/lunaFormat'
import { Icon } from '../common/Icon'
import { btnGhost, btnPrimary } from './buyerStyles'
import { ShipAddressPicker } from './ShipAddressPicker'
import { newKey } from './room/roomUtils'
import { notifyWalletChanged } from './buyerShell'
import { PayMethodPicker, PendingHoldNotice } from './DirectPayParts'
import { isPendingHold, notifyDirectCartChanged, useWalletBalance, walletShort } from './directPay'
import { BUYER_DIRECT_CART_PATH, buyerDirectOrderHref } from '../../utils/directOrderPaths'
import type { DirectQuote, PayMethod, ShipAddress } from '../../types/directOrder'

/**
 * Đặt mua một sản phẩm Mua trên sàn (v0.8 mục 4.1-4.2): chọn số lượng và địa chỉ → báo giá GHN → đặt bằng VNPAY (giữ hàng 15 phút,
 * chuyển sang cổng VNPAY), Ví Luna Cyana (trừ số dư ngay, v0.8.2) hoặc COD (đơn chờ người bán xác nhận). Hoặc thêm vào giỏ.
 * Hết hàng vì chính Buyer đang có đơn VNPAY chờ thanh toán thì mời tiếp tục thanh toán hoặc huỷ đơn chờ.
 */
export function DirectBuyPanel({ productId, stock, shippable = true }: { productId: string; stock: number | null; shippable?: boolean }) {
  const navigate = useNavigate()
  const [qty, setQty] = useState(1)
  const [address, setAddress] = useState<ShipAddress | null>(null)
  const [method, setMethod] = useState<PayMethod>('VNPAY')
  const [quote, setQuote] = useState<DirectQuote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hold, setHold] = useState<ApiError | null>(null)
  const [refresh, setRefresh] = useState(0)
  const balance = useWalletBalance()
  // Giữ nguyên key khi bấm lại sau lỗi mạng để không tạo đơn trùng; đổi lựa chọn là lần đặt mới
  const [key, setKey] = useState(newKey)
  const max = stock ?? 100

  useEffect(() => {
    if (!address) return
    let alive = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- báo giá lại khi đổi số lượng / địa chỉ
    setQuoting(true)
    setError('')
    setHold(null)
    directOrderService.quote(productId, qty, address)
      .then((q) => { if (alive) { setQuote(q); setKey(newKey()) } })
      .catch((e) => {
        if (!alive) return
        setQuote(null)
        if (isPendingHold(e)) setHold(e)
        else setError(getErrorMessage(e))
      })
      .finally(() => { if (alive) setQuoting(false) })
    return () => { alive = false }
  }, [productId, qty, address, refresh])

  const place = async () => {
    if (!address || !quote || busy) return
    setBusy(true)
    setError('')
    try {
      const r = await directOrderService.place({ productId, quantity: qty, address, method, expectedTotal: quote.total_amount }, key)
      if (r.payment_url) {
        window.location.assign(r.payment_url)
        return
      }
      if (method === 'WALLET') notifyWalletChanged()
      navigate(buyerDirectOrderHref(r.order.order_id))
    } catch (e) {
      // Hết hàng: bỏ báo giá cũ để không trông như vẫn đặt được
      if (e instanceof ApiError && e.status === 409) setQuote(null)
      if (isPendingHold(e)) setHold(e)
      else setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const addToCart = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const c = await directOrderService.addToCart(productId, qty)
      notifyDirectCartChanged(c.item_count)
      setNotice(`Đã thêm vào giỏ (${c.item_count} sản phẩm).`)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  // Người bán chưa nhập số đo đóng gói: chưa tính được phí GHN nên chưa cho mua / thêm vào giỏ
  if (!shippable) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm text-luna-body">
        <Icon name="straighten" className="text-lg text-luna-warning" />
        <span><strong className="font-semibold text-luna-text">Chưa mua được.</strong> Người bán chưa cập nhật số đo đóng gói nên chưa tính được phí giao hàng. Vui lòng quay lại sau hoặc liên hệ người bán.</span>
      </p>
    )
  }

  // Hết hàng (vd. mở lại từ đơn cũ): không cho đặt
  if (stock === 0) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm font-semibold text-luna-body">
        <Icon name="remove_shopping_cart" className="text-lg text-luna-danger" />Sản phẩm đã hết hàng.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="buy-qty" className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">
          Số lượng{stock != null && <span className="ml-2 normal-case tracking-normal text-luna-primary">còn {stock} sản phẩm</span>}
        </label>
        <div className="flex items-center rounded-full border border-luna-line">
          <button type="button" aria-label="Giảm" disabled={qty <= 1} onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-1.5 text-luna-body disabled:opacity-40"><Icon name="remove" className="text-base" /></button>
          <input id="buy-qty" inputMode="numeric" value={qty} onChange={(e) => setQty(Math.min(max, Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1)))}
            className="luna-num w-12 bg-transparent text-center text-sm font-semibold text-luna-text outline-none" />
          <button type="button" aria-label="Tăng" disabled={qty >= max} onClick={() => setQty((q) => Math.min(max, q + 1))} className="px-3 py-1.5 text-luna-body disabled:opacity-40"><Icon name="add" className="text-base" /></button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Giao tới</span>
        <ShipAddressPicker value={address} onChange={setAddress} />
      </div>

      <PayMethodPicker
        name="pay"
        value={method}
        onChange={(m) => { setMethod(m); setKey(newKey()) }}
        balance={balance}
        total={quote?.total_amount ?? null}
        vnpayHint="Sản phẩm được giữ cho bạn 15 phút trong lúc thanh toán."
        codHint="Trả tiền cho nhân viên GHN khi nhận hàng."
      />

      {address && (
        <div className="flex flex-col gap-1.5 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-4 text-sm" aria-busy={quoting}>
          {quoting || !quote ? <p className="text-xs text-luna-body">{quoting ? 'Đang tính phí vận chuyển GHN…' : 'Chưa báo giá được.'}</p> : (
            <>
              <div className="flex justify-between gap-3"><span className="text-luna-body">Tiền hàng</span><span className="luna-num font-semibold text-luna-text">{money(quote.subtotal_amount)}</span></div>
              <div className="flex justify-between gap-3"><span className="text-luna-body">Phí vận chuyển GHN</span><span className="luna-num font-semibold text-luna-text">{money(quote.shipping_fee)}</span></div>
              {quote.outstanding_debt > 0 && (
                <div className="flex justify-between gap-3"><span className="text-luna-body">Nợ phí ship hoàn lần trước</span><span className="luna-num font-semibold text-luna-danger">{money(quote.outstanding_debt)}</span></div>
              )}
              <div className="flex justify-between gap-3 border-t border-luna-line/60 pt-1.5"><span className="font-semibold text-luna-text">Tổng thanh toán</span><span className="luna-num text-lg font-bold text-luna-primary">{money(quote.total_amount)}</span></div>
            </>
          )}
        </div>
      )}

      {hold && <PendingHoldNotice error={hold} onCancelled={() => { setHold(null); setKey(newKey()); setRefresh((n) => n + 1) }} />}

      <button type="button" onClick={() => void place()} disabled={!quote || quoting || busy || walletShort(method, balance, quote?.total_amount)} className={`${btnPrimary} w-full !py-3.5 !text-sm`}>
        {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="shopping_bag" className="text-lg" />}
        {method === 'VNPAY' ? 'Đặt mua và thanh toán VNPAY' : method === 'WALLET' ? 'Đặt mua bằng Ví Luna Cyana' : 'Đặt mua (COD)'}
      </button>
      <button type="button" onClick={() => void addToCart()} disabled={busy} className={`${btnGhost} w-full`}>
        <Icon name="add_shopping_cart" className="text-base" />Thêm vào giỏ
      </button>
      {notice && (
        <p role="status" className="rounded-luna-sm border border-luna-success/40 bg-luna-success/10 p-3 text-xs text-luna-success">
          {notice} <Link to={BUYER_DIRECT_CART_PATH} className="font-semibold underline">Xem giỏ hàng</Link>
        </p>
      )}
      {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">{error}</p>}
    </div>
  )
}
