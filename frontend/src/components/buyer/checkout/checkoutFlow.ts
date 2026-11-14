// Luồng thanh toán thật của backend cho 1 phiên đã thắng: giỏ hàng → checkout (ví hoặc VNPAY).
// Backend không có API "winner-payment" riêng; phiên thắng được thanh toán qua /carts + /payments/checkouts.
import { cartService } from '../../../services/cartService'
import { getSession, startCheckout } from '../../../services/paymentService'
import type { CheckoutSession, DeliveryAddress } from '../../../types/payment'

/** Phiên checkout chỉ chứa đúng sản phẩm này? */
export const sessionFor = (s: CheckoutSession | null, productId: string) =>
  !!s && s.items.length === 1 && s.items[0].product_id === productId

/**
 * Chuẩn bị checkout cho 1 lô đã thắng:
 * 1. Dùng lại checkout đang mở nếu nó đúng là lô này.
 * 2. Không thì: thêm lô vào giỏ (gọi lại cũng an toàn), bỏ chọn mọi món khác, chỉ chọn lô này, tạo checkout mới.
 */
export async function prepareLotCheckout(productId: string): Promise<CheckoutSession> {
  const current = await getSession().catch(() => null)
  if (sessionFor(current, productId) && current!.status !== 'failed' && (current!.status !== 'ready' || Date.parse(current!.expiresAt) > Date.now())) return current!
  const added = (await cartService.add(productId, 1)) as { cart_product_id?: string } | undefined
  let cartProductId = added?.cart_product_id
  if (!cartProductId) {
    // Mock / phản hồi cũ không trả mã: tìm trong giỏ
    const cart = await cartService.list(1)
    cartProductId = cart.items.find((i) => i.product_id === productId)?.cart_product_id
  }
  if (!cartProductId) throw new Error('Không tìm thấy lô này trong giỏ thanh toán.')
  await cartService.select(false)
  await cartService.select(true, [cartProductId])
  return startCheckout()
}

/** Tổng phải trả = tạm tính − giảm giá + VAT + phí giao − cọc cấn trừ */
export const checkoutTotal = (s: CheckoutSession, shippingFee: number) => s.subtotal - s.discount + s.tax + shippingFee - s.depositCredit

export const addressKey = (a: DeliveryAddress) => JSON.stringify([a.name, a.phone, a.street, a.city, a.district, a.ward].map((v) => (v ?? '').trim()))

export const addressLine = (a: { street?: string; ward?: string; district?: string; city?: string }) =>
  [a.street, a.ward, a.district, a.city].filter(Boolean).join(', ')
