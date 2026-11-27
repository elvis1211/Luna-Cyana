// Nhãn và đường dẫn màn xử lý của từng loại task Staff (v0.8)
import type { StaffTask } from '../services/api/staffV08Api'
import { STAFF_WAREHOUSE_PATHS } from './staffPaths'

export const TASK_TYPE_LABEL: Record<string, string> = {
  CONSIGNMENT_REQUEST: 'Thẩm định yêu cầu ký gửi',
  PREMIUM_CHECK: 'Kiểm tra hàng Premium',
  RELIST_INQUIRY: 'Hỏi Seller tái đấu giá',
  INBOUND_RECEIVE: 'Nhận hàng ký gửi',
  OUTBOUND_DISPATCH: 'Xuất kho giao hàng',
  CONSIGNMENT_RETURN: 'Trả hàng ký gửi về Seller',
  ORDER_PICKUP_DELAY: 'GHN chưa lấy hàng sau 4 ngày',
  SUPPORT_REQUEST: 'Khiếu nại trả hàng',
  REPUTATION_APPEAL: 'Khiếu nại điểm uy tín',
  ORDER_CANCEL_REVIEW: 'Huỷ đơn bất khả kháng',
  PAYOUT_APPROVAL: 'Duyệt giải ngân',
  REFUND_APPROVAL: 'Hoàn tiền trả hàng',
  RETURN_REVIEW: 'Xử lý tranh chấp hàng trả',
  GHN_CLAIM_REVIEW: 'Xử lý bồi thường GHN',
}

const pad = (prefix: string, id: number) => `${prefix}-${String(id).padStart(3, '0')}`

/** Đường dẫn màn xử lý một task; null nếu chưa có màn riêng */
export function taskLink(t: StaffTask): string | null {
  switch (t.task_type) {
    case 'CONSIGNMENT_REQUEST':
      return t.consignment_id ? `/staff/auction/pricing?consignment=${encodeURIComponent(t.consignment_id)}` : null
    case 'PREMIUM_CHECK':
    case 'RELIST_INQUIRY':
      return t.consignment_id ? `/staff/auction/premium-check?consignment=${encodeURIComponent(t.consignment_id)}` : null
    case 'INBOUND_RECEIVE':
      return `/staff/warehouse/inbound/${encodeURIComponent(pad('INB', t.ref_id))}`
    case 'OUTBOUND_DISPATCH':
      return '/staff/warehouse/outbound'
    case 'CONSIGNMENT_RETURN':
      return '/staff/warehouse/consignment-returns'
    case 'ORDER_PICKUP_DELAY':
      return `${STAFF_WAREHOUSE_PATHS.directOrders}?delayed=1`
    case 'SUPPORT_REQUEST':
    case 'RETURN_REVIEW':
    case 'GHN_CLAIM_REVIEW':
      return `/staff/support/complaints/${encodeURIComponent(pad('CMP', t.ref_id))}`
    case 'REPUTATION_APPEAL':
      return '/staff/support/reputation-appeals'
    case 'ORDER_CANCEL_REVIEW':
      return `/staff/support/order-cancellations?order=${encodeURIComponent(pad('ORD', t.ref_id))}`
    case 'PAYOUT_APPROVAL':
      return `/staff/finance/payouts/${encodeURIComponent(pad('PAY', t.ref_id))}`
    case 'REFUND_APPROVAL':
      return `/staff/finance/refunds?claim=${encodeURIComponent(pad('CMP', t.ref_id))}`
    default:
      return null
  }
}
