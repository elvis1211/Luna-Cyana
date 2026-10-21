import { cartService } from './cartService'
import { USE_MOCK } from './config'
import { ApiError } from './apiError'
import { completeMockSettlement } from './mock-api/cartMock'
import { mockDelay } from './mock-api/mockUtils'
import type { CheckoutSession, PaymentInput } from '../types/payment'

const KEY = 'nexus.mock.checkout.v1'
export const shippingOptions = [
  { id: 'ghn', name: 'GHN Standard', days: '3–5 business days', fee: 30000 },
  { id: 'ghtk', name: 'GHTK Priority', days: '1–2 business days', fee: 45000 },
]
export const MOCK_WALLET_BALANCE = 1000000
function requireMock() {
  if (!USE_MOCK) throw new ApiError(503, 'Payment integration is not connected yet. Enable mock mode to preview checkout.')
}
function save(session: CheckoutSession) { sessionStorage.setItem(KEY, JSON.stringify(session)); return session }
export function getSession(): CheckoutSession | null {
  requireMock()
  try { const raw = sessionStorage.getItem(KEY); return raw ? JSON.parse(raw) as CheckoutSession : null }
  catch { throw new ApiError(400, 'Checkout data could not be restored. Please return to your cart.') }
}
async function selectedCart() {
  const first = await cartService.list()
  const items = [...first.items]
  for (let page = 2; page <= first.pagination.total_pages; page++) items.push(...(await cartService.list(page)).items)
  return { ...first, items: items.filter(i => i.is_selected) }
}
export async function startCheckout() {
  requireMock()
  const validation = await cartService.validate()
  if (!validation.is_valid) throw new ApiError(409, 'Some selected lots are expired or unavailable. Unselect them before continuing.')
  const cart = await selectedCart()
  if (!cart.items.length) throw new ApiError(400, 'Select at least one lot before checkout.')
  const now = Date.now()
  return save({ id: crypto.randomUUID(), items: cart.items, subtotal: cart.summary.subtotal,
    discount: cart.summary.discount_amount, voucher: cart.voucher?.code ?? null, tax: cart.summary.tax_amount,
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 15 * 60000).toISOString(), status: 'ready' })
}
async function revalidate(session: CheckoutSession) {
  if (Date.now() >= Date.parse(session.expiresAt)) throw new ApiError(409, 'Checkout has expired. Return to your cart to start again.')
  const cart = await selectedCart()
  const sameItems = cart.items.length === session.items.length && session.items.every(item => cart.items.some(current =>
    current.cart_product_id === item.cart_product_id && current.unit_price === item.unit_price && current.quantity === 1 &&
    current.item_status === 'AVAILABLE' && (!current.deadline || Date.parse(current.deadline.expires_at) > Date.now())))
  if (!sameItems || cart.summary.subtotal !== session.subtotal || cart.summary.discount_amount !== session.discount || cart.summary.tax_amount !== session.tax || (cart.voucher?.code ?? null) !== session.voucher) {
    throw new ApiError(409, 'Your cart, prices or lot availability changed. Return to your cart and review the latest total.')
  }
}
// One in-flight request per checkout; completed/pending requests replay the same result.
const inFlight = new Map<string, Promise<CheckoutSession>>()
export function submitPayment(input: PaymentInput): Promise<CheckoutSession> {
  requireMock()
  const session = getSession()
  if (!session) return Promise.reject(new ApiError(400, 'No checkout session. Start from your cart.'))
  const pending = inFlight.get(session.id)
  if (pending) return pending
  const operation = processPayment(session, input).finally(() => inFlight.delete(session.id))
  inFlight.set(session.id, operation)
  return operation
}
async function processPayment(session: CheckoutSession, input: PaymentInput) {
  if (session.status === 'paid' || session.status === 'pending') return session
  const { name, phone, street, city } = input.address
  if (!name.trim() || !street.trim() || !city.trim() || !/^[+\d][\d\s().-]{7,19}$/.test(phone.trim())) throw new ApiError(400, 'Please enter a complete delivery address and a valid phone number.')
  if (!input.accepted) throw new ApiError(400, 'Confirm the delivery details and total before paying.')
  const shipping = shippingOptions.find(option => option.id === input.shippingId)
  if (!shipping || !['card', 'paypal', 'wallet', 'vnpay'].includes(input.method)) throw new ApiError(400, 'Choose a valid delivery option and payment method.')
  const total = session.subtotal - session.discount + session.tax + shipping.fee
  if (input.expectedTotal !== total) throw new ApiError(409, 'The total changed. Review it before paying.')
  if (input.method === 'wallet' && total > MOCK_WALLET_BALANCE) throw new ApiError(400, 'Insufficient demo wallet balance. Choose another payment method.')
  await mockDelay()
  await revalidate(session)
  session = { ...session, delivery: { address: { ...input.address }, shippingId: input.shippingId } }
  const receipt = { total, shipping: shipping.fee, method: input.method }
  if (input.outcome === 'failed') return save({ ...session, status: 'failed', receipt })
  if (input.outcome === 'pending') return save({ ...session, status: 'pending', orderId: session.orderId ?? `NX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, receipt })
  completeMockSettlement(session.items)
  return save({ ...session, status: 'paid', orderId: session.orderId ?? `NX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, receipt: { ...receipt, paidAt: new Date().toISOString() } })
}
export function confirmPendingPayment(): Promise<CheckoutSession> {
  requireMock()
  const session = getSession()
  if (!session) return Promise.reject(new ApiError(400, 'No checkout session.'))
  const pending = inFlight.get(session.id)
  if (pending) return pending
  const operation = settlePending(session).finally(() => inFlight.delete(session.id))
  inFlight.set(session.id, operation)
  return operation
}
async function settlePending(session: CheckoutSession) {
  if (session.status === 'paid') return session
  if (session.status !== 'pending' || !session.receipt) throw new ApiError(400, 'No pending payment to confirm.')
  await revalidate(session)
  completeMockSettlement(session.items)
  return save({ ...session, status: 'paid', receipt: { ...session.receipt, paidAt: new Date().toISOString() } })
}
