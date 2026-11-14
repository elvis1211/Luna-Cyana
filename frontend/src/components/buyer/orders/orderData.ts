// "Đơn mua" dựng từ dữ liệu thật đang có: backend CHƯA có API đơn hàng (GET /orders),
// nên mỗi phiên đấu giá đã thắng (GET /bids/me?status=WON) được coi là một đơn, trạng thái suy từ tiền cọc:
//   HELD / LOCKED → chờ thanh toán (còn hạn 24h) hoặc quá hạn; CLEARED → đã thanh toán (backend đổi cọc sang CLEARED khi trả tiền);
//   FORFEITED → quá hạn, mất cọc; REFUNDED → đã huỷ / hoàn cọc.
import { bidService } from '../../../services/bidService'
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
  /** Hạn thanh toán = lúc phiên kết thúc + 24 giờ */
  dueAt: string
  price: number
}

export const paymentDue = (b: MyBid) => new Date(Date.parse(b.end_time) + PAY_HOURS * 3_600_000).toISOString()

export function orderState(b: MyBid, now = Date.now()): OrderState {
  switch (b.deposit.status) {
    case 'CLEARED': return 'PAID'
    case 'FORFEITED': return 'OVERDUE'
    case 'REFUNDED': return 'CANCELLED'
    default: return Date.parse(paymentDue(b)) > now ? 'AWAITING' : 'OVERDUE'
  }
}

export const toOrder = (b: MyBid, now = Date.now()): Order => ({ bid: b, state: orderState(b, now), dueAt: paymentDue(b), price: b.hammer_price ?? b.my_bid_amount })

/** Tất cả phiên đã thắng (tải từng trang 50 dòng), mới nhất trước */
export async function loadOrders(keyword?: string): Promise<Order[]> {
  const rows: MyBid[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await bidService.myBids({ status: 'WON', keyword: keyword || undefined, page, size: PAGE })
    rows.push(...res.data)
    if (page >= res.pagination.total_pages) break
  }
  const now = Date.now()
  return rows.map((b) => toOrder(b, now)).sort((a, b) => Date.parse(b.bid.end_time) - Date.parse(a.bid.end_time))
}

/** Một đơn theo mã phiên (keyword của /bids/me chỉ tìm theo tên sản phẩm nên tải hết rồi lọc) */
export async function loadOrder(auctionId: string): Promise<Order | null> {
  return (await loadOrders()).find((o) => o.bid.auction_id === auctionId) ?? null
}

export const orderHref = (auctionId: string) => `/buyer/orders/${encodeURIComponent(auctionId)}`
export const payHref = (auctionId: string) => `/auction/${encodeURIComponent(auctionId)}/pay`
