// Phiên đã kết thúc cung cấp kết quả đấu giá; API đơn bán cung cấp trạng thái thanh toán đã xác minh.
// Quy tắc theo docs/business-rules.md: người thắng thanh toán trong 24 giờ; quá hạn thì tịch thu cọc (10% giá khởi điểm),
// chia 70% cho người bán / 30% cho sàn (DEC-05-14); người bán bàn giao GHN trong 48 giờ, tối đa 72 giờ kể từ khi người mua thanh toán (SHIP-02).
import { orderService } from '../../../services/orderService'
import { sellerAuctionService } from '../../../services/sellerAuctionService'
import type { ApiOrder } from '../../../types/order'
import type { SellerAuction } from '../../../types/sellerAuction'
import type { PillTone } from '../../buyer/BuyerUi'
import { depositFor } from '../../guest/lunaFormat'

export const PAY_HOURS = 24
export const SELLER_DEPOSIT_SHARE = 0.7
const PAGE = 100
const MAX_PAGES = 10

export type SaleState = 'AWAITING' | 'PAID' | 'FORFEITED'

export const SALE_STATE: Record<SaleState, { label: string; tone: PillTone; icon: string }> = {
  AWAITING: { label: 'Chờ người mua thanh toán', tone: 'warn', icon: 'timer' },
  PAID: { label: 'Người mua đã thanh toán', tone: 'ok', icon: 'check_circle' },
  FORFEITED: { label: 'Người thắng quá hạn · tịch thu cọc', tone: 'alert', icon: 'gavel' },
}

export interface Sale {
  auction: SellerAuction
  state: SaleState
  price: number
  /** Hạn người thắng thanh toán (backend tính); khi chờ người bán bổ sung số đo thì chưa có hạn */
  payDue: string
  /** Người thắng đang chờ người bán bổ sung số đo đóng gói: chưa tính giờ thanh toán */
  awaitingSeller: boolean
  /** Tiền cọc của người thắng (ước tính theo 10% giá khởi điểm) */
  deposit: number
  /** Phần người bán nhận khi tịch thu cọc */
  forfeitShare: number
  buyer: string | null
  /** Đơn thật (GET /seller/orders) khi người thắng đã thanh toán; null nếu chưa có đơn */
  apiOrder: ApiOrder | null
}

export function toSale(a: SellerAuction): Sale | null {
  // VOIDED: kết quả lô đã huỷ, không thành đơn bán
  if (a.status !== 'ENDED' || a.hammer_price == null || a.settlement_status === 'VOIDED') return null
  const due = a.payment_due_at ? Date.parse(a.payment_due_at) : Date.parse(a.end_time) + PAY_HOURS * 3_600_000
  // The backend confirms forfeiture; an overdue VNPay payment can still be awaiting reconciliation.
  const state: SaleState = a.settlement_status === 'COMPLETED' ? 'PAID'
    : a.settlement_status === 'NOT_COMPLETED' ? 'FORFEITED' : 'AWAITING'
  const deposit = depositFor(a.starting_price ?? a.estimate_low ?? a.hammer_price)
  return {
    auction: a,
    state,
    price: a.hammer_price,
    payDue: new Date(due).toISOString(),
    awaitingSeller: !!a.awaiting_seller_data,
    deposit,
    forfeitShare: Math.round(deposit * SELLER_DEPOSIT_SHARE),
    buyer: a.bid_history?.[0]?.bidder_label ?? null,
    apiOrder: null,
  }
}

/** Mọi phiên đã kết thúc (gom các trang), mới nhất trước */
export async function loadEnded(): Promise<SellerAuction[]> {
  const rows: SellerAuction[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await sellerAuctionService.myAuctions({ tab: 'ENDED', page, size: PAGE })
    rows.push(...res.data)
    if (page >= res.pagination.total_pages) break
  }
  return rows.sort((a, b) => Date.parse(b.end_time) - Date.parse(a.end_time))
}

// GET /seller/orders trả mã phiên dạng "AUC-019", còn GET /auction/{id}/detail trả "19": đưa về cùng một khoá để ghép đơn với phiên
const AUCTION_ID_PREFIX = 'AUC-'
const auctionKey = (id: string) => {
  const raw = id.trim().toUpperCase()
  const digits = raw.startsWith(AUCTION_ID_PREFIX) ? raw.slice(AUCTION_ID_PREFIX.length) : raw
  return /^\d+$/.test(digits) ? String(Number(digits)) : raw
}

/** Đơn bán thật từ GET /seller/orders, gom theo mã phiên. Lỗi thì bỏ qua: danh sách vẫn dựng từ phiên đã kết thúc. */
async function loadApiOrdersByAuction(): Promise<Map<string, ApiOrder>> {
  const byAuction = new Map<string, ApiOrder>()
  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const res = await orderService.sellerList({ page, size: PAGE })
      // API sorts newest first; a failed earlier attempt must not replace the latest order.
      for (const o of res.items) for (const i of o.items) if (i.auction_id && !byAuction.has(auctionKey(i.auction_id))) byAuction.set(auctionKey(i.auction_id), o)
      if (page * res.size >= res.total) break
    }
  } catch {
    /* không có đơn thật: giữ cách dựng cũ */
  }
  return byAuction
}

/** Gắn đơn thật kèm chi tiết (có địa chỉ giao hàng, chỉ Seller của đơn thấy) vào một đơn bán. */
export async function withOrderDetail(sale: Sale | null): Promise<Sale | null> {
  if (!sale) return sale
  const real = (await loadApiOrdersByAuction()).get(auctionKey(sale.auction.auction_id))
  if (!real) return sale
  try {
    return withApiOrder(sale, await orderService.sellerGet(real.order_id))
  } catch {
    return withApiOrder(sale, real)
  }
}

export async function loadSales(): Promise<{ sales: Sale[]; unsold: SellerAuction[] }> {
  const ended = await loadEnded()
  const real = await loadApiOrdersByAuction()
  const sales: Sale[] = []
  const unsold: SellerAuction[] = []
  for (const a of ended) {
    const s = toSale(a)
    if (s) sales.push(withApiOrder(s, real.get(auctionKey(a.auction_id)) ?? null))
    else unsold.push(a)
  }
  return { sales, unsold }
}

function withApiOrder(sale: Sale, apiOrder: ApiOrder | null): Sale {
  const paid = apiOrder?.payment_status === 'PAID' || apiOrder?.payment_status === 'HELD'
  // Confirming an order (including COD) is independent of receiving payment.
  return { ...sale, apiOrder, state: paid ? 'PAID' : sale.state }
}

export const saleHref = (auctionId: string) => `/seller/orders/${encodeURIComponent(auctionId)}`
