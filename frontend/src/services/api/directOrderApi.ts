// Gọi API thật — Mua trên sàn: đặt một sản phẩm, giỏ nhiều Seller, vòng đời đơn của Buyer và Seller.
import type {
  CartLineInput, CartQuote, CheckoutGroup, DirectCart, DirectPlaced, DirectQuote, OrderLifecycle, PayMethod, ShipAddress,
} from '../../types/directOrder'
import { request } from './httpClient'

const enc = encodeURIComponent

// ------------------------------------------------------------------ đặt một sản phẩm

/** POST /orders/quote — total_amount = tiền hàng + phí ship GHN (+ nợ cũ); dùng làm expected_total khi đặt */
export const quote = (productId: string, quantity: number, address: ShipAddress) =>
  request<DirectQuote>('POST', '/orders/quote', { product_id: productId, quantity, address })

/** POST /orders — Idempotency-Key giữ nguyên khi bấm lại để không tạo đơn trùng */
export const place = (input: { productId: string; quantity: number; address: ShipAddress; method: PayMethod; expectedTotal: number }, key: string) =>
  request<DirectPlaced>('POST', '/orders', {
    product_id: input.productId, quantity: input.quantity, address: input.address,
    payment_method: input.method, expected_total: input.expectedTotal,
  }, { 'Idempotency-Key': key })

/** POST /orders/{id}/vnpay-payment — thanh toán lại trong hạn giữ hàng gốc */
export const retryPayment = (orderId: string) => request<DirectPlaced>('POST', `/orders/${enc(orderId)}/vnpay-payment`)

/** POST /orders/{id}/cancel-pending-payment — huỷ đơn VNPAY đang chờ (đơn từ giỏ thì huỷ cả nhóm), hàng về kho ngay */
export const cancelPendingPayment = (orderId: string) =>
  request<{ order_id?: string; checkout_id?: string; status: string }>('POST', `/orders/${enc(orderId)}/cancel-pending-payment`)

// ------------------------------------------------------------------ vòng đời đơn

export const buyerLifecycle = (orderId: string) => request<OrderLifecycle>('GET', `/orders/${enc(orderId)}/lifecycle`)

export const requestCancel = (orderId: string, reason: string) =>
  request<OrderLifecycle>('POST', `/orders/${enc(orderId)}/cancel-request`, { reason })

export const sellerLifecycle = (orderId: string) => request<OrderLifecycle>('GET', `/seller/orders/${enc(orderId)}/lifecycle`)

export const confirm = (orderId: string) => request<OrderLifecycle>('POST', `/seller/orders/${enc(orderId)}/confirm`)

export const reject = (orderId: string, reason: string) =>
  request<OrderLifecycle>('POST', `/seller/orders/${enc(orderId)}/reject`, { reason })

export const cancelBySeller = (orderId: string, reason: string) =>
  request<OrderLifecycle>('POST', `/seller/orders/${enc(orderId)}/cancel`, { reason })

export const createWaybill = (orderId: string) => request<OrderLifecycle>('POST', `/seller/orders/${enc(orderId)}/waybill`)

export const respondCancelRequest = (orderId: string, approve: boolean, note: string) =>
  request<OrderLifecycle>('POST', `/seller/orders/${enc(orderId)}/cancel-request/decision`, { approve, note })

// ------------------------------------------------------------------ giỏ nhiều Seller

export const cart = () => request<DirectCart>('GET', '/direct-cart')

export const addToCart = (productId: string, quantity: number) =>
  request<DirectCart>('POST', '/direct-cart/items', { product_id: productId, quantity })

/** quantity = 0 bỏ khỏi giỏ */
export const updateCartItem = (productId: string, quantity: number) =>
  request<DirectCart>('PATCH', `/direct-cart/items/${enc(productId)}`, { quantity })

export const removeCartItem = (productId: string) => request<DirectCart>('DELETE', `/direct-cart/items/${enc(productId)}`)

/** items rỗng = mọi sản phẩm trong giỏ */
export const cartQuote = (items: CartLineInput[], address: ShipAddress) =>
  request<CartQuote>('POST', '/direct-cart/quote', { items, address })

export const cartCheckout = (input: { items: CartLineInput[]; address: ShipAddress; method: PayMethod; expectedTotal: number }, key: string) =>
  request<CheckoutGroup>('POST', '/direct-cart/checkout', {
    items: input.items, address: input.address, payment_method: input.method, expected_total: input.expectedTotal,
  }, { 'Idempotency-Key': key })

export const checkoutGroup = (checkoutId: string) => request<CheckoutGroup>('GET', `/direct-cart/checkouts/${enc(checkoutId)}`)

export const retryGroupPayment = (checkoutId: string) =>
  request<CheckoutGroup>('POST', `/direct-cart/checkouts/${enc(checkoutId)}/vnpay-payment`)
