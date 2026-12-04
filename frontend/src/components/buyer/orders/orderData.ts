// "Đơn mua": mỗi phiên đã thắng (GET /bids/me?status=WON) là một dòng, trạng thái suy từ tiền cọc. Phiên đã trả tiền có thêm
// đơn thật từ GET /orders (apiOrder): trạng thái đơn, trạng thái thanh toán (hai trường riêng), địa chỉ giao hàng, vận đơn.
// Cách suy từ tiền cọc:
//   HELD / LOCKED → chờ thanh toán (còn hạn 24h) hoặc quá hạn; CLEARED → đã thanh toán (backend đổi cọc sang CLEARED khi trả tiền);
//   FORFEITED → quá hạn, mất cọc; REFUNDED → đã huỷ / hoàn cọc.
import { bidService } from '../../../services/bidService'
import { orderService } from '../../../services/orderService'
import type { ApiOrder } from '../../../types/order'
import type { MyBid } from '../../../types/bid'
import type { PillTone } from '../BuyerUi'

export const PAY_HOURS = 24
const PAGE = 50
const MAX_PAGES = 10

export type OrderState = 'AWAITING' | 'PAID' | 'OVERDUE' | 'CANCELLED'

export const ORDER_STATE: Record<OrderState, { label: string; tone: PillTone; icon: string }> = {
  AWAITING: { label: 'Chờ thanh toán', tone: 'warn', icon: 'timer' },
  PAID: { label: 'Đã thanh toán', tone: 'ok', icon: 'check_circle' },
  OVERDUE: { label: 'Quá hạn thanh toán', tone: 'alert', icon: 'timer_off' },
  CANCELLED: { label: 'Đã huỷ', tone: 'mute', icon: 'block' },
}

export interface Order {
  bid: MyBid
  state: OrderState
  /** Hạn thanh toán (backend tính); lô chờ người bán bổ sung thông tin thì chưa có hạn, giữ mốc dự phòng để sắp xếp */
  dueAt: string
  /** Người bán đang bổ sung số đo đóng gói: chưa tính giờ thanh toán, chưa thanh toán được, cọc vẫn giữ */
  awaitingSeller: boolean
  price: number
  /** Đơn thật (GET /orders) khi phiên đã được thanh toán; null nếu chưa có đơn */
  apiOrder: ApiOrder | null
}

/** Hạn thanh toán: lấy của backend (đã tính lúc người bán bổ sung xong dữ liệu); bản cũ không có thì phiên kết thúc + 24 giờ */
export const paymentDue = (b: MyBid) =>
  b.payment_due_at ?? new Date(Date.parse(b.end_time) + PAY_HOURS * 3_600_000).toISOString()

export function orderState(b: MyBid, now = Date.now()): OrderState {
  // Kết quả phiên bị huỷ (cọc hoàn hoặc đang hoàn): không bao giờ là đơn chờ thanh toán
  if (b.result_voided) return 'CANCELLED'
  switch (b.deposit.status) {
    case 'CLEARED': return 'PAID'
    case 'FORFEITED': return 'OVERDUE'
    case 'REFUNDED': return 'CANCELLED'
    // Chờ người bán bổ sung thông tin: chưa có hạn nên chưa thể quá hạn
    default: return b.awaiting_seller_data || Date.parse(paymentDue(b)) > now ? 'AWAITING' : 'OVERDUE'
  }
}

export const toOrder = (b: MyBid, now = Date.now(), apiOrder: ApiOrder | null = null): Order =>
  ({ bid: b, state: orderState(b, now), dueAt: paymentDue(b), awaitingSeller: !!b.awaiting_seller_data, price: b.hammer_price ?? b.my_bid_amount, apiOrder })

/** Đơn thật từ GET /orders, gom theo mã phiên (đơn đã trả tiền mới có). Lỗi thì bỏ qua: danh sách vẫn dựng từ phiên đã thắng. */
async function loadApiOrdersByAuction(): Promise<Map<string, ApiOrder>> {
  const byAuction = new Map<string, ApiOrder>()
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await orderService.list({ page, size: PAGE })
      // Newest first: keep the current order rather than an older failed payment attempt.
      for (const o of res.items) for (const i of o.items) if (i.auction_id && !byAuction.has(i.auction_id)) byAuction.set(i.auction_id, o)
      if (page * res.size >= res.total) break
    }
  } catch {
    /* không có đơn thật: giữ cách dựng cũ */
  }
  return byAuction
}

/** Tất cả phiên đã thắng (tải từng trang 50 dòng), mới nhất trước */
export async function loadOrders(keyword?: string): Promise<Order[]> {
  const rows: MyBid[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await bidService.myBids({ status: 'WON', keyword: keyword || undefined, page, size: PAGE })
    rows.push(...res.data)
    if (page >= res.pagination.total_pages) break
  }
  const now = Date.now()
  const real = await loadApiOrdersByAuction()
  return rows.map((b) => toOrder(b, now, real.get(b.auction_id) ?? null)).sort((a, b) => Date.parse(b.bid.end_time) - Date.parse(a.bid.end_time))
}

/** Một đơn theo mã phiên (keyword của /bids/me chỉ tìm theo tên sản phẩm nên tải hết rồi lọc) */
export async function loadOrder(auctionId: string): Promise<Order | null> {
  const found = (await loadOrders()).find((o) => o.bid.auction_id === auctionId) ?? null
  if (!found?.apiOrder) return found
  // Danh sách không kèm địa chỉ giao hàng, vận đơn, lịch sử: lấy chi tiết đơn (GET /orders/{id})
  try {
    return { ...found, apiOrder: await orderService.get(found.apiOrder.order_id) }
  } catch {
    return found
  }
}

export const orderHref = (auctionId: string) => `/buyer/orders/${encodeURIComponent(auctionId)}`
export const payHref = (auctionId: string) => `/auction/${encodeURIComponent(auctionId)}/pay`
