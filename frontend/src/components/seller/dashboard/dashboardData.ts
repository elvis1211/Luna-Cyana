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
  /** Tất cả sản phẩm bị từ chối (gồm bản sửa không đạt) */
  rejectedProducts: SellerProductSummary[]
  /** Kho chứa phần lớn sản phẩm chờ duyệt / bị từ chối, để nút "Xem" mở đúng tab kho */
  pendingInventory: SellerProductSummary['inventory_type']
  rejectedInventory: SellerProductSummary['inventory_type']
  live: SellerAuction[]
  upcoming: SellerAuction[]
  ended: SellerAuction[]
  /** null = API ký gửi chưa sẵn sàng */
  consignments: ConsignmentSummary[] | null
}

const ok = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null)

/** Kho Bày Bán trừ khi mọi sản phẩm trong danh sách đều thuộc Kho Ký Gửi */
const mainInventory = (rows: SellerProductSummary[]): SellerProductSummary['inventory_type'] =>
  rows.length > 0 && rows.every((r) => r.inventory_type === 'CONSIGNMENT') ? 'CONSIGNMENT' : 'DIRECT_SALE'

/** /seller/inventory lọc sẵn theo trạng thái duyệt và kho */
export const inventoryHref = (status: 'PENDING_REVIEW' | 'REJECTED', kho: SellerProductSummary['inventory_type']) =>
  `/seller/inventory?trang-thai=${status}${kho === 'CONSIGNMENT' ? '&kho=CONSIGNMENT' : ''}`

export async function loadSellerDashboard(): Promise<SellerDashboard> {
  const [summary, pending, rejected, live, upcoming, ended, consign] = await Promise.allSettled([
    sellerAuctionService.mySummary(),
    sellerProductService.listMyProducts({ status: 'PENDING_REVIEW', size: 100 }),
    sellerProductService.listMyProducts({ status: 'REJECTED', size: 100 }),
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
    pendingInventory: mainInventory(ok(pending)?.data ?? []),
    rejectedInventory: mainInventory(ok(rejected)?.data ?? []),
    live: ok(live)?.data ?? [],
    upcoming: ok(upcoming)?.data ?? [],
    ended: (ok(ended)?.data ?? []).slice().sort((a, b) => Date.parse(b.end_time) - Date.parse(a.end_time)),
    consignments: ok(consign)?.data ?? null,
  }
}

/** Hạn người thắng thanh toán (ms): của backend (tính từ lúc đủ dữ liệu); bản cũ không có thì kết thúc + 24 giờ. null = chưa tính giờ */
export const payDueAt = (a: SellerAuction): number | null =>
  a.awaiting_seller_data ? null : a.payment_due_at ? Date.parse(a.payment_due_at) : Date.parse(a.end_time) + PAY_HOURS * 3_600_000

/** Phiên đã có người thắng nhưng người thắng chưa thanh toán: còn hạn, hoặc đang chờ người bán bổ sung số đo (chưa có hạn) */
export const awaitingPayment = (a: SellerAuction, now: number) => {
  const due = payDueAt(a)
  return a.settlement_status === 'AWAITING_PAYMENT' && (due === null || due > now)
}

export const sellerAuctionHref = (id: string) => `/seller/auction/${encodeURIComponent(id)}`
export const consignmentHref = (id: string, sub = '') => `/seller/consignments/${encodeURIComponent(id)}${sub}`
export const productHref = (id: string) => `/seller/inventory/${encodeURIComponent(id)}`
