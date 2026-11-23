import type { PillTone } from '../buyer/BuyerUi'
import type { OrderShippingAddress, PaymentStatus } from '../../types/order'

export type OrderPillMeta = { label: string; tone: PillTone; icon: string }

/** Trạng thái đơn (order_status). Giá trị lạ vẫn hiện nguyên văn thay vì để trống. */
export const ORDER_STATUS_LABEL: Record<string, OrderPillMeta> = {
  PENDING_CONFIRMATION: { label: 'Chờ người bán xác nhận', tone: 'warn', icon: 'hourglass_top' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'ok', icon: 'task_alt' },
  PREPARING: { label: 'Đang chuẩn bị hàng', tone: 'cyan', icon: 'inventory_2' },
  SHIPPED: { label: 'Đang giao', tone: 'cyan', icon: 'local_shipping' },
  DELIVERED: { label: 'Đã giao', tone: 'ok', icon: 'inventory' },
  COMPLETED: { label: 'Hoàn tất', tone: 'ok', icon: 'verified' },
  CANCELLED: { label: 'Đã huỷ', tone: 'mute', icon: 'block' },
  RETURN_REQUESTED: { label: 'Đang yêu cầu trả hàng', tone: 'warn', icon: 'assignment_return' },
  RETURNING: { label: 'Đang hoàn về người bán', tone: 'warn', icon: 'keyboard_return' },
  RETURNED: { label: 'Đã trả hàng', tone: 'mute', icon: 'assignment_returned' },
  // Giá trị cũ của luồng checkout
  PENDING: { label: 'Đang xử lý', tone: 'warn', icon: 'hourglass_top' },
  PAYMENT_PENDING: { label: 'Đang xử lý', tone: 'warn', icon: 'hourglass_top' },
  PAID: { label: 'Đã tiếp nhận', tone: 'ok', icon: 'task_alt' },
  FAILED: { label: 'Không thành công', tone: 'alert', icon: 'error' },
  EXPIRED: { label: 'Hết hạn', tone: 'mute', icon: 'timer_off' },
  PROCESSING: { label: 'Đang chuẩn bị hàng', tone: 'cyan', icon: 'inventory_2' },
  SHIPPING: { label: 'Đang giao', tone: 'cyan', icon: 'local_shipping' },
}

/** Trạng thái thanh toán (payment_status): COD có thể đã xác nhận/giao mà vẫn UNPAID. */
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, OrderPillMeta> = {
  UNPAID: { label: 'Chưa thanh toán', tone: 'warn', icon: 'payments' },
  PENDING: { label: 'Đang chờ thanh toán', tone: 'warn', icon: 'timer' },
  PAID: { label: 'Đã thanh toán', tone: 'ok', icon: 'check_circle' },
  HELD: { label: 'Tiền đang giữ', tone: 'cyan', icon: 'lock' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'mute', icon: 'currency_exchange' },
}

export const ORDER_SOURCE_LABEL = { AUCTION: 'Đấu giá', BUY_NOW: 'Mua ngay', DIRECT_SALE: 'Mua trên sàn' } as const

export const shippingAddressLine = (a: OrderShippingAddress) =>
  [a.street, a.ward, a.district, a.province].filter(Boolean).join(', ')
