import type { Pagination } from './common'

export type SellerAuctionStatus = 'DRAFT' | 'PENDING_REVIEW' | 'REJECTED' | 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELLED'
export type SellerAuctionFormat = 'LIVE_STREAMING' | 'TIMED' | 'EVENING_SALE'
/** VOIDED: kết quả lô đã huỷ (sản phẩm không còn được bán), cọc người thắng đã hoàn 100%, không phạt ai */
export type SettlementStatus = 'COMPLETED' | 'AWAITING_PAYMENT' | 'NOT_COMPLETED' | 'VOIDED'

export interface SellerAuctionBidRecord {
  sequence: number
  bidder_label: string
  amount: number
  timestamp: string
  audit_status: string
}

export interface SellerAuctionUpsertPayload {
  items: { product_id: string; quantity: number }[]
  product_id: string
  category: string
  brand?: string | null
  location: string
  lot_count: number
  format: SellerAuctionFormat
  image_url?: string | null
  image_urls?: string[]
  start_time: string
  end_time: string
  buy_now_price?: number | null
  extended_bidding: boolean
  reserve_price?: number | null
  description?: string
}

export interface SellerAuctionItem {
  product_id: string
  quantity: number
}

/** Status filters shown on the seller auction list. */
export type SellerAuctionTab = 'ALL' | 'LIVE' | 'UPCOMING' | 'PENDING_REVIEW' | 'REJECTED' | 'DRAFT' | 'ENDED' | 'CANCELLED'
export type SellerAuctionSort = 'UPCOMING_TIME' | 'ADDED_TIME'

/** Một dòng của GET /auction/my_auction_list */
export interface SellerAuction {
  /** PREMIUM: hàng ký gửi đã về kho Luna Cyana và được kiểm tra; ONLINE: Seller tự giữ hàng */
  service_type?: 'PREMIUM' | 'ONLINE'
  auction_id: string
  product_id: string
  product_name: string
  category: string
  brand?: string | null
  location: string
  lot_count: number
  items?: SellerAuctionItem[]
  format: SellerAuctionFormat
  image_url: string | null
  image_urls?: string[]
  status: SellerAuctionStatus
  start_time: string
  end_time: string
  created_at: string
  /** Giá cao nhất hiện tại (chỉ có khi ACTIVE) */
  current_bid: number | null
  bid_count: number
  bidder_count: number
  estimate_low: number
  estimate_high: number
  starting_price?: number | null
  bid_increment?: number | null
  buy_now_price?: number | null
  extended_bidding?: boolean
  reserve_price?: number | null
  description?: string
  bid_history?: SellerAuctionBidRecord[]
  /** Số người đã đăng ký trước (SCHEDULED) */
  pre_registered: number
  /** Giá búa (chỉ có khi ENDED) */
  hammer_price: number | null
  settlement_status: SettlementStatus | null
  /** Người thắng đang chờ người bán bổ sung số đo đóng gói: hạn thanh toán chưa bắt đầu tính */
  awaiting_seller_data?: boolean
  /** Hạn thanh toán thật của người thắng do backend tính; null khi chưa có người thắng hoặc đang chờ bổ sung */
  payment_due_at?: string | null
  /** Lý do Staff từ chối (chỉ có khi REJECTED) */
  reject_reason?: string | null
}

export interface SellerAuctionListParams {
  tab?: SellerAuctionTab
  sort?: SellerAuctionSort
  page?: number
  size?: number
  search?: string
}

export interface SellerAuctionListResponse {
  data: SellerAuction[]
  pagination: Pagination
}

/** GET /auction/my_auction_summary — số liệu 3 thẻ thống kê + số đếm trên tab */
export interface SellerAuctionSummary {
  total: number
  live: number
  upcoming: number
  ended: number
  cancelled?: number
  draft: number
  pending_review?: number
  rejected?: number
  new_this_month: number
  highest_live_bid: number | null
  next_open_time: string | null
}
