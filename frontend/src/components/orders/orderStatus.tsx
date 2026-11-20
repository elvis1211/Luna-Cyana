import { Pill } from '../buyer/BuyerUi'
import type { PillTone } from '../buyer/BuyerUi'
import type { ApiOrder } from '../../types/order'
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from './orderLabels'

/** Hai nhãn riêng: một cho trạng thái đơn, một cho trạng thái thanh toán. */
export function OrderStatusPills({ order }: { order: Pick<ApiOrder, 'order_status' | 'payment_status'> }) {
  const o = ORDER_STATUS_LABEL[order.order_status] ?? { label: order.order_status, tone: 'mute' as PillTone, icon: 'help' }
  const p = PAYMENT_STATUS_LABEL[order.payment_status] ?? { label: order.payment_status, tone: 'mute' as PillTone, icon: 'help' }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Pill tone={o.tone} icon={o.icon}>Đơn: {o.label}</Pill>
      <Pill tone={p.tone} icon={p.icon}>Thanh toán: {p.label}</Pill>
    </span>
  )
}
