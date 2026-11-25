import { useState } from 'react'
import { Link } from 'react-router-dom'
import { directOrderService } from '../../services/directOrderService'
import type { ApiError } from '../../services/apiError'
import { getErrorMessage } from '../../services/apiError'
import { money } from '../guest/lunaFormat'
import { Icon } from '../common/Icon'
import { buyerDirectOrderHref } from '../../utils/directOrderPaths'
import type { PayMethod } from '../../types/directOrder'
import { WALLET_NAME } from './directPay'

/** Ba cách thanh toán Mua trên sàn: VNPAY, Ví Luna Cyana, COD. Ví hiện số dư và báo thiếu tiền theo tổng đã báo giá. */
export function PayMethodPicker({ value, onChange, balance, total, vnpayHint, codHint, name }: {
  value: PayMethod
  onChange: (m: PayMethod) => void
  balance: number | null
  total: number | null
  vnpayHint: string
  codHint: string
  name: string
}) {
  const short = value === 'WALLET' && balance != null && total != null && balance < total
  const options: [PayMethod, string, React.ReactNode][] = [
    ['VNPAY', 'VNPAY', vnpayHint],
    ['WALLET', WALLET_NAME, <>Trừ số dư ví ngay khi đặt, không cần đăng nhập VNPay. Số dư: <span className="luna-num font-semibold text-luna-text">{balance == null ? '—' : money(balance)}</span></>],
    ['COD', 'Thanh toán khi nhận hàng (COD)', codHint],
  ]
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-luna-body">Phương thức thanh toán</legend>
      {options.map(([k, t, d]) => (
        <label key={k} className={`flex cursor-pointer gap-3 rounded-luna-sm border p-3.5 transition-colors ${value === k ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line'}`}>
          <input type="radio" name={name} checked={value === k} onChange={() => onChange(k)} className="mt-1 size-4 accent-luna-primary" />
          <span><span className="block text-sm font-semibold text-luna-text">{t}</span><span className="mt-0.5 block text-xs text-luna-body">{d}</span></span>
        </label>
      ))}
      {short && (
        <p role="status" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">
          Số dư ví thiếu {money((total ?? 0) - (balance ?? 0))} so với tổng thanh toán.{' '}
          <Link to="/buyer/wallet" className="font-semibold underline">Nạp tiền vào ví</Link>
        </p>
      )}
    </fieldset>
  )
}

const timeOf = (iso: unknown) => {
  const d = typeof iso === 'string' ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : null
}

/**
 * Hết hàng vì chính Buyer đang có đơn VNPAY chờ thanh toán giữ sản phẩm: mời tiếp tục thanh toán đơn đó, hoặc huỷ đơn chờ
 * để hàng về kho ngay rồi đặt lại bằng cách khác (đơn đặt từ giỏ thì huỷ cả nhóm).
 */
export function PendingHoldNotice({ error, onCancelled }: { error: ApiError; onCancelled: () => void }) {
  const orderId = typeof error.details?.order_id === 'string' ? error.details.order_id : null
  const fromCart = typeof error.details?.checkout_id === 'string'
  const until = timeOf(error.details?.hold_expires_at)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')

  const cancel = async () => {
    if (!orderId) return
    setBusy(true)
    setFailure('')
    try {
      await directOrderService.cancelPendingPayment(orderId)
      onCancelled()
    } catch (e) {
      setFailure(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div role="alert" className="flex flex-col gap-2.5 rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 p-3.5 text-xs text-luna-body">
      <p className="flex items-start gap-2 text-luna-text">
        <Icon name="hourglass_top" className="shrink-0 text-base text-luna-primary" />
        <span>
          Bạn đang có đơn VNPay {orderId && <span className="luna-num font-semibold">{orderId}</span>} chờ thanh toán và đơn đó đang giữ sản phẩm này
          {until ? <> tới <span className="luna-num font-semibold">{until}</span></> : null}.
          {fromCart ? ' Đơn được đặt từ giỏ nên huỷ sẽ huỷ cả lần thanh toán giỏ đó.' : ''}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {orderId && (
          <Link to={buyerDirectOrderHref(orderId)} className="rounded-full bg-luna-primary px-3.5 py-1.5 font-semibold text-luna-bg">Tiếp tục thanh toán</Link>
        )}
        <button type="button" disabled={busy || !orderId} onClick={() => void cancel()} className="rounded-full border border-luna-line px-3.5 py-1.5 font-semibold text-luna-text hover:border-luna-primary/50 disabled:opacity-50">
          {busy ? 'Đang huỷ…' : 'Huỷ đơn chờ để đổi cách thanh toán'}
        </button>
      </div>
      {failure && <p className="text-luna-danger">{failure}</p>}
    </div>
  )
}
