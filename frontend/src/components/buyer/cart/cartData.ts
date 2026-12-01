// Giỏ lô đấu giá của người mua = các lô đấu giá đã thắng đang chờ thanh toán (backend /carts chỉ nhận lô thắng, số lượng luôn 1).
// Backend không tự bỏ lô vừa thắng vào giỏ, nên mỗi lần mở giỏ ta thêm các đơn "Chờ thanh toán" còn thiếu (POST /carts/items an toàn khi gọi lại).
import { cartService } from '../../../services/cartService'
import type { Cart, CartItem } from '../../../types/cart'
import { loadOrders } from '../orders/orderData'

const PAGE = 50
const MAX_PAGES = 10

export const CART_CHANGED = 'nexus:cart-changed'

/** Báo header cập nhật số món trong giỏ */
export const notifyCartChanged = (count?: number) => window.dispatchEvent(new CustomEvent(CART_CHANGED, { detail: count }))

/** Toàn bộ giỏ (gom các trang) */
export async function loadCart(): Promise<Cart> {
  const first = await cartService.list(1, PAGE)
  const items: CartItem[] = [...first.items]
  for (let page = 2; page <= Math.min(first.pagination.total_pages, MAX_PAGES); page++) {
    items.push(...(await cartService.list(page, PAGE)).items)
  }
  return { ...first, items }
}

/** Thêm các lô thắng đang chờ thanh toán chưa có trong giỏ. Lỗi từng lô (đã thanh toán, đã từ chối…) được bỏ qua. */
export async function syncWonLots(cart: Cart): Promise<boolean> {
  const inCart = new Set(cart.items.map((i) => i.product_id))
  const missing = (await loadOrders()).filter((o) => o.state === 'AWAITING' && !inCart.has(o.bid.product_id))
  if (!missing.length) return false
  const results = await Promise.allSettled(missing.map((o) => cartService.add(o.bid.product_id, 1)))
  return results.some((r) => r.status === 'fulfilled')
}

/** Món còn chọn được để thanh toán */
export const payable = (i: CartItem, now = Date.now()) =>
  i.item_status === 'AVAILABLE' && (!i.deadline || !i.deadline.expires_at || Date.parse(i.deadline.expires_at) > now)
