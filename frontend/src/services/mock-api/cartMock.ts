import { CART_IMAGES } from '../../utils/cartImages'
import type { Cart, CartItem, CartRemoveResult, CartValidation, Voucher } from '../../types/cart'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'

export const CART_STORAGE_KEY = 'nexus.mock.cart.v1'
interface StoredCart { items: CartItem[]; code: string | null; subscriptions: string[] }
const offers = [
  { code: 'VIP-HOROLOGY', discount_value: 30000, min_order_amount: 100000, description: '30,000 ₫ off orders of 100,000 ₫ or more.' },
  { code: 'FIRST-ACQUISITION', discount_value: 10000, min_order_amount: 50000, description: '10,000 ₫ off orders of 50,000 ₫ or more.' },
  { code: 'ESCROW-FREE', discount_value: 20000, min_order_amount: 500000, description: 'Mock escrow allowance: 20,000 ₫ off orders of 500,000 ₫ or more.' },
  { code: 'GENEVA-VAULT-2025', discount_value: 25000, min_order_amount: 200000, description: '25,000 ₫ off orders of 200,000 ₫ or more.' },
  { code: 'SUMMER-CONCIERGE', discount_value: 15000, min_order_amount: 150000, description: '15,000 ₫ off orders of 150,000 ₫ or more.' },
  { code: 'HERITAGE-PASS', discount_value: 50000, min_order_amount: 1000000, description: '50,000 ₫ off orders of 1,000,000 ₫ or more.' },
]
function seed(): CartItem[] {
  return [
    ['PRD-5270P-01', 'Patek Philippe Grand Complications 5270P', '084', 150000, 1, 24],
    ['PRD-DSR-420', 'Atelier Diamond Signet Ring 4.2ct', '112', 160000, 1, 12],
    ['PRD-VAP-1978', 'Vintage Audemars Chronograph 1978', '139', 150000, 1, -1],
    ['PRD-CRASH-056', 'Cartier Crash Skeleton Watch 18k Rose Gold', '056', 220000, 1, 18],
  ].map((row, i) => ({
    cart_product_id: `CP-00${i + 1}`, product_id: String(row[0]), product_name: String(row[1]),
    product_condition: i === 2 ? 'Vault allocation depleted · Out of stock in Geneva Freezone' : 'Certified Mint & Seal Intact',
    warehouse_name: i === 3 ? 'Paris Saleroom' : 'Geneva Vault', image_url: CART_IMAGES[String(row[0])],
    lot_number: String(row[2]), unit_price: Number(row[3]), quantity: Number(row[4]), line_total: Number(row[3]) * Number(row[4]),
    previous_unit_price: null, item_status: i === 2 ? 'OUT_OF_STOCK' : 'AVAILABLE',
    is_selected: i !== 2, stock: i === 2 ? 0 : 1,
    deadline: { type: i === 1 ? 'ESCROW_DEPOSIT_LOCK' : 'PAYMENT_CLEARANCE', expires_at: new Date(Date.now() + Number(row[5]) * 3600000).toISOString() },
  }))
}
function save(state: StoredCart) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state))
}
function read(): StoredCart {
  const raw = localStorage.getItem(CART_STORAGE_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as StoredCart
      if (Array.isArray(parsed.items) && Array.isArray(parsed.subscriptions)) return parsed
    } catch { /* Recover from corrupt demo storage. */ }
  }
  const initial = { items: seed(), code: 'VIP-HOROLOGY', subscriptions: [] }
  save(initial)
  return initial
}
function available(item: CartItem) {
  return item.item_status === 'AVAILABLE' && (!item.deadline || !item.deadline.expires_at || Date.parse(item.deadline.expires_at) > Date.now())
}
function snapshot(state: StoredCart, page = 1, size = 4): Cart {
  const items = state.items.map(item => ({ ...item, line_total: item.quantity * item.unit_price,
    item_status: item.item_status === 'AVAILABLE' && !available(item) ? 'EXPIRED' as const : item.item_status,
    is_selected: item.is_selected,
  }))
  const selected = items.filter(item => item.is_selected)
  const subtotal = selected.filter(available).reduce((sum, item) => sum + item.line_total, 0)
  const offer = offers.find(v => v.code === state.code && subtotal >= v.min_order_amount)
  const discount = Math.min(subtotal, offer?.discount_value ?? 0)
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(Math.max(1, page), pages)
  return { cart_id: 'NX-70291-VN', currency: 'VND', total_items: items.length, selected_count: selected.length,
    items: items.slice((current - 1) * size, current * size),
    pagination: { page: current, size, total_items: items.length, total_pages: pages },
    voucher: offer ? { code: offer.code, discount_amount: discount } : null,
    summary: { subtotal, discount_amount: discount, tax_amount: 0, shipping_fee: 0, total_amount: subtotal - discount },
  }
}
function find(state: StoredCart, id: string) {
  const item = state.items.find(i => i.cart_product_id === id)
  if (!item) throw new ApiError(404, 'Cart item not found.')
  return item
}
function checkQuantity(item: CartItem, quantity: number) {
  if (quantity !== 1) throw new ApiError(400, 'Each auction lot has a fixed quantity of 1.')
  if (!available(item)) throw new ApiError(409, 'This allocation is unavailable or expired.')
  if (quantity > (item.stock ?? 1)) throw new ApiError(409, `Only ${item.stock ?? 1} units are available.`)
}
export async function list(page = 1, size = 4) { await mockDelay(); return snapshot(read(), page, size) }
export async function count() { await mockDelay(); return { total_items: read().items.length } }
export async function reset(empty: boolean) {
  await mockDelay(); save({ items: empty ? [] : seed(), code: empty ? null : 'VIP-HOROLOGY', subscriptions: [] })
}
export async function add(product_id: string, quantity = 1) {
  await mockDelay()
  const state = read()
  const existing = state.items.find(i => i.product_id === product_id)
  const item = existing ?? seed().find(i => i.product_id === product_id)
  if (!item) throw new ApiError(404, 'Không tìm thấy sản phẩm.')
  const next = quantity
  if (!Number.isInteger(quantity) || quantity < 1) throw new ApiError(400, 'Invalid quantity.')
  checkQuantity(item, next)
  item.quantity = next; item.is_selected = true
  if (!existing) state.items.push(item)
  save(state)
}
export async function update(id: string, quantity: number) {
  await mockDelay(); const state = read(); const item = find(state, id)
  checkQuantity(item, quantity); item.quantity = quantity; save(state)
}
// The mock has no wallet, so nothing is really forfeited; totals are recomputed exactly like the backend does.
function removalResult(state: StoredCart, removed: number): CartRemoveResult {
  const cart = snapshot(state)
  return { message: 'Removed from cart', removed_count: removed, forfeited_amount: 0,
    total_items: cart.total_items, selected_count: cart.selected_count, summary: cart.summary }
}
export async function remove(id: string): Promise<CartRemoveResult> {
  await mockDelay(); const state = read(); find(state, id)
  state.items = state.items.filter(i => i.cart_product_id !== id); save(state)
  return removalResult(state, 1)
}
export async function removeSelected(): Promise<CartRemoveResult> {
  await mockDelay(); const state = read()
  const selected = state.items.filter(i => i.is_selected && available(i))
  if (!selected.length) throw new ApiError(400, 'No item selected')
  const ids = new Set(selected.map(i => i.cart_product_id))
  state.items = state.items.filter(i => !ids.has(i.cart_product_id)); save(state)
  return removalResult(state, selected.length)
}
export async function select(is_selected: boolean, cart_product_ids?: string[]) {
  await mockDelay(); const state = read()
  cart_product_ids?.forEach(id => find(state, id))
  state.items.forEach(i => {
    if (!cart_product_ids || cart_product_ids.includes(i.cart_product_id)) i.is_selected = is_selected
  }); save(state)
}
export async function vouchers(): Promise<{ data: Voucher[] }> {
  await mockDelay(); const cart = snapshot(read())
  return { data: offers.map(v => ({ ...v, is_applicable: cart.summary.subtotal >= v.min_order_amount,
    is_applied: cart.voucher?.code === v.code, reason: cart.summary.subtotal < v.min_order_amount ? 'Minimum order amount not reached.' : null })) }
}
export async function applyVoucher(code: string) {
  await mockDelay(); const state = read(); const offer = offers.find(v => v.code === code.trim().toUpperCase())
  if (!offer) throw new ApiError(404, 'Voucher code not found.')
  if (snapshot(state).voucher) throw new ApiError(409, 'Remove the current voucher before applying another.')
  if (snapshot(state).summary.subtotal < offer.min_order_amount) throw new ApiError(422, 'Minimum order amount not reached.')
  state.code = offer.code; save(state)
}
export async function removeVoucher() { await mockDelay(); const state = read(); state.code = null; save(state) }
export async function notify(id: string) {
  await mockDelay(); const state = read(); const item = find(state, id)
  if (available(item)) throw new ApiError(409, 'This item is already available.')
  const subscribed = state.subscriptions.includes(id)
  if (!subscribed) { state.subscriptions.push(id); save(state) }
  return { message: subscribed ? 'Already subscribed (demo).' : 'Restock notification saved in this demo. No email will be sent.' }
}
export async function validate(): Promise<CartValidation> {
  await mockDelay(); const state = read(); const selected = state.items.filter(i => i.is_selected)
  if (!selected.length) throw new ApiError(400, 'Select at least one available item.')
  const issues = selected.filter(i => !available(i) || i.quantity > (i.stock ?? 1)).map(i => ({ cart_product_id: i.cart_product_id, code: 'UNAVAILABLE', message: `${i.product_name}: allocation expired or stock insufficient.` }))
  return { is_valid: issues.length === 0, issues }
}





// Used only by simulated settlement after checkout validates the latest cart.
export function completeMockSettlement(expectedItems: CartItem[]) {
  const state = read()
  for (const expected of expectedItems) {
    const item = find(state, expected.cart_product_id)
    if (!available(item) || item.quantity !== 1 || item.unit_price !== expected.unit_price) {
      throw new ApiError(409, 'A lot is no longer available at the confirmed price.')
    }
  }
  const paidIds = new Set(expectedItems.map(item => item.cart_product_id))
  state.items = state.items.filter(item => !paidIds.has(item.cart_product_id))
  state.code = null
  save(state)
}
