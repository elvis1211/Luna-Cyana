// Module đơn hàng: GET /orders, GET /orders/{id} (Buyer) và GET /seller/orders, GET /seller/orders/{id} (Seller).
// Trạng thái đơn (order_status) và trạng thái thanh toán (payment_status) là hai trường riêng: không suy cái này từ cái kia.

/** Giá trị order_status hiện có. PAID, PAYMENT_PENDING, FAILED... là giá trị cũ của luồng checkout, sprint 6 sẽ chuẩn hoá. */
export type OrderStatus =
  | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'PREPARING' | 'SHIPPED' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED'
  | 'PENDING' | 'PAYMENT_PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'PROCESSING' | 'SHIPPING'
  | 'RETURN_REQUESTED' | 'RETURNING' | 'RETURNED'

export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PAID' | 'HELD' | 'REFUNDED'

/** AUCTION: phiên chốt theo giờ · BUY_NOW: phiên chốt bằng Mua ngay · DIRECT_SALE: bán thẳng (chưa có luồng tạo đơn) */
export type OrderSource = 'AUCTION' | 'BUY_NOW' | 'DIRECT_SALE'

export interface OrderItem {
  product_id: string
  product_name: string
  quantity: number
  unit_price: number
  line_total: number
  /** Có khi dòng hàng đến từ phiên đấu giá (kể cả Mua ngay) */
  auction_id: string | null
  source_type: OrderSource
}

/** Chỉ có ở chi tiết đơn của Seller của đơn và của chính Buyer đặt đơn */
export interface OrderShippingAddress {
  receiver_name: string
  receiver_phone: string
  street: string
  ward: string | null
  district: string | null
  province: string
}

export interface OrderShipment {
  status: string
  tracking_number: string | null
}

export interface OrderStatusEntry {
  status: string
  changed_at: string
}

export interface ApiOrder {
  order_id: string
  source_type: OrderSource
  order_status: OrderStatus | string
  payment_status: PaymentStatus
  payment_method: string | null
  order_time: string
  buyer_id: string
  seller_id: string | null
  subtotal_amount: number
  /** Shared multi-Seller orders expose own subtotal only; global amounts are omitted. */
  amounts_scope?: 'ORDER' | 'SELLER_ITEMS'
  discount_amount?: number
  shipping_fee?: number
  tax?: number
  platform_fee?: number
  deposit_applied?: number
  total_amount?: number
  /** Nợ phí ship cũ (từ chối nhận COD trước đó) đã cộng vào tổng đơn này */
  debt_collected?: number | null
  items: OrderItem[]
  voucher_code?: string
  payment_deadline?: string
  // --- chỉ có ở chi tiết ---
  shipping_address?: OrderShippingAddress
  shipments?: OrderShipment[]
  status_history?: OrderStatusEntry[]
}

/** Body GET /orders và GET /seller/orders. page bắt đầu từ 1. */
export interface OrdersPage {
  page: number
  size: number
  total: number
  items: ApiOrder[]
}

export interface OrderListParams {
  status?: string
  payment_status?: PaymentStatus
  /** Tìm theo tên sản phẩm */
  keyword?: string
  page?: number
  size?: number
}
