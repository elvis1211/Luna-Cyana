import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { directOrderService } from '../../services/directOrderService'
import { getErrorMessage } from '../../services/apiError'
import { money } from '../guest/lunaFormat'
import { Icon } from '../common/Icon'
import { btnGhost, btnPrimary } from './buyerStyles'
import { ShipAddressPicker } from './ShipAddressPicker'
import { newKey } from './room/roomUtils'
import { BUYER_DIRECT_CART_PATH, buyerDirectOrderHref } from '../../utils/directOrderPaths'
import type { DirectQuote, PayMethod, ShipAddress } from '../../types/directOrder'

/**
 * Đặt mua một sản phẩm Mua trên sàn (v0.8 mục 4.1-4.2): chọn số lượng và địa chỉ → báo giá GHN → đặt bằng VNPAY (giữ hàng 15 phút,
 * chuyển sang cổng VNPAY) hoặc COD (đơn chờ người bán xác nhận). Hoặc thêm vào giỏ để gom nhiều sản phẩm, nhiều người bán.
 */
export function DirectBuyPanel({ productId, stock }: { productId: string; stock: number | null }) {
  const navigate = useNavigate()
  const [qty, setQty] = useState(1)
  const [address, setAddress] = useState<ShipAddress | null>(null)
  const [method, setMethod] = useState<PayMethod>('VNPAY')
  const [quote, setQuote] = useState<DirectQuote | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // Giữ nguyên key khi bấm lại sau lỗi mạng để không tạo đơn trùng; đổi lựa chọn là lần đặt mới
  const [key, setKey] = useState(newKey)
  const max = stock ?? 100

  useEffect(() => {
    if (!address) return
    let alive = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- báo giá lại khi đổi số lượng / địa chỉ
    setQuoting(true)
    setError('')
    directOrderService.quote(productId, qty, address)
      .then((q) => { if (alive) { setQuote(q); setKey(newKey()) } })
      .catch((e) => { if (alive) { setQuote(null); setError(getErrorMessage(e)) } })
      .finally(() => { if (alive) setQuoting(false) })
    return () => { alive = false }
  }, [productId, qty, address])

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
      navigate(buyerDirectOrderHref(r.order.order_id))
    } catch (e) {
      setError(getErrorMessage(e))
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
      setNotice(`Đã thêm vào giỏ (${c.item_count} sản phẩm).`)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="buy-qty" className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Số lượng</label>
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

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-luna-body">Phương thức thanh toán</legend>
        {([
          ['VNPAY', 'VNPAY: thanh toán trước', 'Sản phẩm được giữ cho bạn 15 phút trong lúc thanh toán.'],
          ['COD', 'Thanh toán khi nhận hàng (COD)', 'Trả tiền cho nhân viên GHN khi nhận hàng.'],
        ] as const).map(([k, t, d]) => (
          <label key={k} className={`flex cursor-pointer gap-3 rounded-luna-sm border p-3.5 transition-colors ${method === k ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line'}`}>
            <input type="radio" name="pay" checked={method === k} onChange={() => { setMethod(k); setKey(newKey()) }} className="mt-1 size-4 accent-luna-primary" />
            <span><span className="block text-sm font-semibold text-luna-text">{t}</span><span className="mt-0.5 block text-xs text-luna-body">{d}</span></span>
          </label>
        ))}
      </fieldset>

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

      <button type="button" onClick={() => void place()} disabled={!quote || quoting || busy} className={`${btnPrimary} w-full !py-3.5 !text-sm`}>
        {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="shopping_bag" className="text-lg" />}
        {method === 'VNPAY' ? 'Đặt mua và thanh toán VNPAY' : 'Đặt mua (COD)'}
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
