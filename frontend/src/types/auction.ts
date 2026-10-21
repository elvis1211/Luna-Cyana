import type { Product } from './product'

export type AuctionStatus = 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELLED'

export interface AuctionSummary {
  auction_id: string
  product_id: string
  current_price: number
  status: AuctionStatus
  end_time: string
}

export interface AuctionDetail extends AuctionSummary {
  seller_id: string
  starting_price: number
  bid_increment: number
  start_time: string
  // ── Trường hiển thị cho trang lot (chưa có trong API_LIST_FULL — BE có thể trả thêm, FE coi là tuỳ chọn) ──
  /** Số lot trong phiên, VD "042" */
  lot_number?: string
  /** Tên phiên đấu giá, VD "Important Geneva Timepieces & Grand Complications" */
  auction_name?: string
  /** Nơi lưu giữ lot, VD "Geneva Freeport Safe 07-A" */
  vault_location?: string
  /** Số phút đã gia hạn anti-sniping */
  extended_minutes?: number
}

export interface AuctionListResponse {
  items: AuctionSummary[]
  page: number
  page_size: number
  total: number
}

export interface AuctionListParams {
  page?: number
  page_size?: number
  status?: AuctionStatus
}

export interface AuctionCardData {
  auction: AuctionSummary
  product?: Product
}
