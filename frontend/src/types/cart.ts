export interface CartItem {
  cart_product_id: string
  product_id: string
  product_name: string
  product_condition: string
  warehouse_name: string
  image_url: string
  lot_number: string
  quantity: number
  unit_price: number
  previous_unit_price: number | null
  line_total: number
  /** AWAITING_SELLER: người bán đang bổ sung số đo đóng gói, chưa tính giờ và chưa thanh toán được */
  item_status: 'AVAILABLE' | 'OUT_OF_STOCK' | 'UNAVAILABLE' | 'EXPIRED' | 'PAYMENT_PENDING' | 'AWAITING_SELLER'
  is_selected: boolean
  /** type AWAITING_SELLER: người bán đang bổ sung dữ liệu, chưa tính giờ thanh toán (expires_at = null) */
  deadline: { type: string; expires_at: string | null } | null
  stock?: number
}
export interface Cart {
  cart_id: string
  currency: string
  total_items: number
  selected_count: number
  selectable_count?: number
  items: CartItem[]
  pagination: { page: number; size: number; total_items: number; total_pages: number }
  voucher: { code: string; discount_amount: number } | null
  summary: { subtotal: number; discount_amount: number; tax_amount: number; shipping_fee: number; total_amount: number }
  /** Thời hạn thanh toán lô thắng (giờ), theo cấu hình backend */
  payment_window_hours?: number
}
/** Response of DELETE /carts/items/{id} and DELETE /carts/items?selected=true: the cart totals after the removal. */
export interface CartRemoveResult {
  message: string
  removed_count: number
  /** Total deposit forfeited for the won lots that were removed (0 for expired/unavailable lots). */
  forfeited_amount: number
  total_items: number
  selected_count: number
  summary: Cart['summary']
}
export interface Voucher {
  code: string
  description: string
  discount_value: number
  min_order_amount: number
  is_applicable: boolean
  is_applied: boolean
  reason: string | null
}
export interface CartValidation {
  is_valid: boolean
  issues: { cart_product_id: string; code: string; message: string }[]
}
