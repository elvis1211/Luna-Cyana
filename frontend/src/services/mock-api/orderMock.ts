// Mock API — Đơn hàng (Buyer và Seller). Hai đơn mẫu: phiên thắng đã trả bằng ví, và Mua ngay trả COD đã xác nhận
// (đơn đã xác nhận nhưng thanh toán vẫn UNPAID, để thấy hai trạng thái là hai trường riêng).
import { ApiError } from '../apiError'
import type { ApiOrder, OrderListParams, OrdersPage } from '../../types/order'
import { mockDelay } from './mockUtils'

const BUYER = 'USR-001'
const SELLER = 'USR-002'
const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
const address = { receiver_name: 'Nguyễn Văn An', receiver_phone: '0900000000', street: '12 Lê Lợi', ward: 'Phường Bến Nghé', district: 'Quận 1', province: 'Hồ Chí Minh' }

const ORDERS: ApiOrder[] = [
  {
    order_id: 'ORD-002', source_type: 'BUY_NOW', order_status: 'CONFIRMED', payment_status: 'UNPAID', payment_method: 'COD', order_time: ago(3),
    buyer_id: BUYER, seller_id: SELLER, subtotal_amount: 800_000, discount_amount: 0, shipping_fee: 30_000, tax: 80_000, platform_fee: 0, deposit_applied: 80_000, total_amount: 830_000,
    items: [{ product_id: 'PRD-102', product_name: 'Đèn bàn đồng cổ', quantity: 1, unit_price: 800_000, line_total: 800_000, auction_id: 'AUC-102', source_type: 'BUY_NOW' }],
    shipping_address: address, shipments: [], status_history: [{ status: 'CONFIRMED', changed_at: ago(2) }],
  },
  {
    order_id: 'ORD-001', source_type: 'AUCTION', order_status: 'PAID', payment_status: 'PAID', payment_method: 'NEXUS_WALLET', order_time: ago(30),
    buyer_id: BUYER, seller_id: SELLER, subtotal_amount: 1_500_000, discount_amount: 0, shipping_fee: 30_000, tax: 150_000, platform_fee: 0, deposit_applied: 150_000, total_amount: 1_530_000,
    items: [{ product_id: 'PRD-101', product_name: 'Đồng hồ Seiko cổ điển', quantity: 1, unit_price: 1_500_000, line_total: 1_500_000, auction_id: 'AUC-101', source_type: 'AUCTION' }],
    shipping_address: address, shipments: [{ status: 'QUEUED', tracking_number: null }], status_history: [{ status: 'PAID', changed_at: ago(30) }],
  },
]

const summary = (o: ApiOrder): ApiOrder => {
  const { shipping_address: _a, shipments: _s, status_history: _h, ...rest } = o
  void _a; void _s; void _h
  return rest
}

async function page(params?: OrderListParams): Promise<OrdersPage> {
  await mockDelay()
  const pageNo = params?.page ?? 1
  const size = params?.size ?? 10
  if (pageNo < 1) throw new ApiError(400, 'page must be at least 1')
  const keyword = params?.keyword?.trim().toLowerCase()
  const rows = ORDERS
    .filter((o) => !params?.status || o.order_status === params.status.toUpperCase())
    .filter((o) => !params?.payment_status || o.payment_status === params.payment_status)
    .filter((o) => !keyword || o.items.some((i) => i.product_name.toLowerCase().includes(keyword)))
  return { page: pageNo, size, total: rows.length, items: rows.slice((pageNo - 1) * size, pageNo * size).map(summary) }
}

async function one(orderId: string): Promise<ApiOrder> {
  await mockDelay()
  const found = ORDERS.find((o) => o.order_id === orderId.toUpperCase())
  if (!found) throw new ApiError(404, 'Order not found')
  return found
}

export async function confirmReceived(orderId: string) {
  await mockDelay()
  const found = ORDERS.find((o) => o.order_id === orderId.toUpperCase())
  if (!found) throw new ApiError(404, 'Order not found')
  if (found.order_status !== 'DELIVERED') throw new ApiError(409, 'Only delivered orders can be confirmed as received')
  found.order_status = 'COMPLETED'
  return { order_id: found.order_id, order_status: 'COMPLETED', receipt_confirmed_at: new Date().toISOString() }
}

export const list = page
export const get = one
export const sellerList = page
export const sellerGet = one
