// Mua trên sàn (v0.8 mục 4): đặt một sản phẩm (POST /orders) hoặc giỏ nhiều Seller (/direct-cart), vòng đời đơn (/lifecycle).
import type { ApiOrder } from './order'

/** Địa chỉ giao GHN gửi kèm báo giá / đặt mua (khớp CheckoutModels.Address ở backend) */
export interface ShipAddress {
  name: string
  phone: string
  street: string
  /** Tỉnh / thành phố */
  city: string
  district: string
  ward: string
}

/** WALLET = Ví Luna Cyana: trừ số dư ngay khi đặt (v0.8.2) */
export type PayMethod = 'VNPAY' | 'COD' | 'WALLET'

export interface DirectQuote {
  product_id: string
  quantity: number
  unit_price: number
  subtotal_amount: number
  shipping_fee: number
  total_amount: number
  available_quantity: number
  /** Nợ phí ship hoàn từ lần từ chối nhận COD trước, đã cộng vào total */
  outstanding_debt: number
}

export interface DirectPlaced {
  order: ApiOrder
  /** Chỉ có với VNPAY */
  payment_url: string | null
  hold_expires_at: string | null
}

export type LifecycleAction = 'CONFIRM' | 'REJECT' | 'CREATE_WAYBILL' | 'CANCEL' | 'RESPOND_CANCEL_REQUEST' | 'REQUEST_CANCEL' | 'CONFIRM_RECEIVED'

/** GET /orders/{id}/lifecycle và /seller/orders/{id}/lifecycle (mục 4.3) */
export interface OrderLifecycle {
  order_id: string
  order_status: string
  payment_status: string
  payment_method: string | null
  order_time: string
  confirm_deadline: string
  free_cancel_until: string
  seller_cancel_until: string
  waybill_deadline: string
  auto_cancel_at: string | null
  waybill_warning: boolean
  /** Seller huỷ ngay bây giờ thì bị gì: NONE, LATE_CANCEL_{điểm}, null = không huỷ được nữa */
  seller_cancel_penalty_now: string | null
  confirmed_at: string | null
  waybill_code: string | null
  waybill_created_at: string | null
  picked_up_at: string | null
  cancel_request_status: 'PENDING' | 'APPROVED' | 'REJECTED' | null
  cancel_penalty_status: string | null
  available_actions: LifecycleAction[]
}

// ------------------------------------------------------------------ giỏ nhiều Seller

export interface CartLine {
  product_id: string
  product_name: string
  image_url: string | null
  unit_price: number
  quantity: number
  line_total: number
  available: number
  purchasable: boolean
  /** MISSING_PARCEL_DATA: người bán chưa nhập số đo đóng gói, chưa tính được phí giao hàng */
  issue: 'NOT_FOR_SALE' | 'OUT_OF_STOCK' | 'MISSING_PARCEL_DATA' | null
}

export interface CartSellerGroup {
  seller_id: string | null
  seller_name: string | null
  items: CartLine[]
  subtotal: number
}

export interface DirectCart {
  sellers: CartSellerGroup[]
  item_count: number
  subtotal: number
}

export interface CartQuoteOrder {
  seller_id: string
  items: { product_id: string; product_name: string; unit_price: number; quantity: number; line_total: number }[]
  subtotal: number
  shipping_fee: number
  total: number
}

export interface CartQuote {
  orders: CartQuoteOrder[]
  order_count: number
  outstanding_debt: number
  total_amount: number
}

export interface CheckoutGroup {
  checkout_id: string
  payment_method: PayMethod
  status: 'PAYMENT_PENDING' | 'PAID' | 'EXPIRED' | 'PLACED'
  total_amount: number
  payment_url: string | null
  hold_expires_at: string | null
  orders: ApiOrder[]
}

export interface CartLineInput {
  product_id: string
  quantity: number
}
