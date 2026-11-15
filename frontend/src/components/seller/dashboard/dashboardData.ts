// Số liệu trang Tổng quan người bán, ghép từ các API đang có:
//   /auction/my_auction_summary, /auction/my_auction_list, /product/my_products, /seller/consignments.
// Backend CHƯA có API đơn bán / giao hàng / doanh thu / Escrow, nên các ô đó của thiết kế được thay bằng số liệu thật ở trên.
import { consignmentService } from '../../../services/consignmentService'
import { sellerAuctionService } from '../../../services/sellerAuctionService'
import { sellerProductService } from '../../../services/sellerProductService'
import type { ConsignmentSummary } from '../../../types/consignment'
import type { SellerAuction, SellerAuctionSummary } from '../../../types/sellerAuction'
import type { SellerProductSummary } from '../../../types/sellerProduct'

export const PAY_HOURS = 24

export interface SellerDashboard {
  summary: SellerAuctionSummary | null
  pendingProducts: number | null
  rejectedProducts: SellerProductSummary[]
  live: SellerAuction[]
  upcoming: SellerAuction[]
  ended: SellerAuction[]
  /** null = API ký gửi chưa sẵn sàng */
  consignments: ConsignmentSummary[] | null
}

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null)

export async function loadSellerDashboard(): Promise<SellerDashboard> {
  const [summary, pending, rejected, live, upcoming, ended, consign] = await Promise.allSettled([
    sellerAuctionService.mySummary(),
    sellerProductService.listMyProducts({ status: 'PENDING_REVIEW', size: 1 }),
    sellerProductService.listMyProducts({ status: 'REJECTED', size: 5 }),
    sellerAuctionService.myAuctions({ tab: 'LIVE', page: 1, size: 10 }),
    sellerAuctionService.myAuctions({ tab: 'UPCOMING', sort: 'UPCOMING_TIME', page: 1, size: 5 }),
    sellerAuctionService.myAuctions({ tab: 'ENDED', page: 1, size: 50 }),
    consignmentService.listConsignments(),
  ])
  // Không lấy được gì cả → báo lỗi để trang hiện nút thử lại
  if ([summary, pending, live, ended].every((r) => r.status === 'rejected')) throw (summary as PromiseRejectedResult).reason
  return {
    summary: ok(summary),
    pendingProducts: ok(pending)?.pagination.total_items ?? null,
    rejectedProducts: ok(rejected)?.data ?? [],
    live: ok(live)?.data ?? [],
    upcoming: ok(upcoming)?.data ?? [],
    ended: (ok(ended)?.data ?? []).slice().sort((a, b) => Date.parse(b.end_time) - Date.parse(a.end_time)),
    consignments: ok(consign)?.data ?? null,
  }
}

/** Phiên đã có người thắng nhưng người thắng chưa thanh toán (còn hạn 24 giờ) */
export const awaitingPayment = (a: SellerAuction, now: number) =>
  a.settlement_status === 'AWAITING_PAYMENT' && Date.parse(a.end_time) + PAY_HOURS * 3_600_000 > now

export const sellerAuctionHref = (id: string) => `/seller/auction/${encodeURIComponent(id)}`
export const consignmentHref = (id: string, sub = '') => `/seller/consignments/${encodeURIComponent(id)}${sub}`
export const productHref = (id: string) => `/seller/inventory/${encodeURIComponent(id)}`
