import { useState } from 'react'
import { Icon } from '../common/Icon'
import { btnGhost, btnPrimary } from '../buyer/buyerStyles'
import { orderService } from '../../services/orderService'
import { getErrorMessage } from '../../services/apiError'

/**
 * Nút "Đã nhận được hàng" cho Buyer (đơn đã giao): bấm xong hỏi lại vì xác nhận là chốt đơn, không trả hàng được nữa.
 * Không bấm thì hết 7 ngày kể từ khi giao, hệ thống tự hoàn tất đơn.
 */
export function ConfirmReceivedButton({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const confirm = async () => {
    setBusy(true)
    setError('')
    try {
      await orderService.confirmReceived(orderId)
      setAsking(false)
      onDone()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`${btnPrimary} w-full`}>
        <Icon name="task_alt" className="text-base" />Đã nhận được hàng
      </button>
    )
  }
  return (
    <div role="alertdialog" aria-label="Xác nhận đã nhận hàng" className="flex flex-col gap-3 rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="task_alt" className="text-lg text-luna-primary" />Xác nhận đã nhận hàng?</p>
      <p className="text-xs leading-relaxed text-luna-body">
        Chỉ xác nhận khi hàng đúng mô tả và hoạt động tốt. Sau khi xác nhận, đơn hoàn tất ngay và bạn <strong className="text-luna-text">không thể yêu cầu trả hàng</strong> nữa.
        Nếu muốn dùng thử thêm, cứ để đó: hết 7 ngày kể từ khi giao, hệ thống tự hoàn tất đơn.
      </p>
      {error && <p role="alert" className="text-xs text-luna-danger">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => void confirm()} className={btnPrimary}>{busy ? 'Đang xác nhận…' : 'Xác nhận'}</button>
        <button type="button" disabled={busy} onClick={() => { setAsking(false); setError('') }} className={btnGhost}>Để sau</button>
      </div>
    </div>
  )
}
