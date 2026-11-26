import type { AuctionStatus, AuctionSummary } from './auction'

/** Các tab trên trang Live Auctions (GET /auction/auction_tabs) */
export type AuctionTab = 'LIVE_NOW' | 'ENDING_SOON' | 'UPCOMING' | 'MOST_POPULAR' | 'ENDED'

export interface AuctionTabCounts {
  live_now: number
  ending_soon: number
  upcoming: number
  most_popular: number
  ended: number
}

/** RELEVANCE: điểm BM25 + fuzzy với từ khoá (backend mặc định khi có keyword mà không gửi sort) */
export type AuctionSort = 'ENDING_SOONEST' | 'NEWLY_LISTED' | 'PRICE_DESC' | 'PRICE_ASC' | 'MOST_BIDS' | 'RELEVANCE'

export type LotCondition = 'EXCELLENT' | 'VERY_GOOD' | 'GOOD'

/** Bộ lọc dùng chung cho /auction_list và /auction_tabs */
export interface LiveAuctionFilters {
  keyword?: string
  category_id?: string
  min_price?: number
  max_price?: number
  condition?: LotCondition
  /** Loại phiên: PREMIUM / ONLINE; bỏ trống = mọi loại */
  service_type?: 'PREMIUM' | 'ONLINE'
}

export interface LiveAuctionListParams extends LiveAuctionFilters {
  tab?: AuctionTab
  sort?: AuctionSort
  page?: number
  page_size?: number
  /** Trang cửa hàng: chỉ lot của người bán này (USR-007) */
  seller_id?: string
}

/**
 * Một lot trên lưới Live Auctions = AuctionSummary (GET /auction/auction_list)
 * + các trường hiển thị trên thẻ (tên/ảnh sản phẩm, danh mục, số bid, ...).
 */
export interface LiveAuctionItem extends AuctionSummary {
  lot_number: string
  product_name: string
  category_id: string
  category_name: string
  image_url: string | null
  condition: LotCondition
  starting_price: number
  start_time: string
  bid_count: number
  /** Gia hạn anti-sniping (nhãn EXTENDED +5M) — số phút đã gia hạn */
  extended_minutes: number
  /** Chỉ có khi SCHEDULED */
  estimate_low: number | null
  estimate_high: number | null
  pre_registrations: number
  /** Chỉ có khi ENDED */
  hammer_price: number | null
  /** Giá Mua ngay (tuỳ chọn, BR-AUC-01); null nếu phiên không có */
  buy_now_price?: number | null
  is_watchlisted: boolean
  /** PREMIUM: hàng đã về kho Luna Cyana và được kiểm tra; ONLINE: người bán tự giữ hàng */
  service_type?: 'PREMIUM' | 'ONLINE'
}

export interface LiveAuctionListResponse {
  items: LiveAuctionItem[]
  page: number
  page_size: number
  total: number
}

/** GET /auction/auction_result/{auctionId} */
export interface AuctionResult {
  auction_id: string
  status: Extract<AuctionStatus, 'ENDED'>
  hammer_price: number
  reserve_met: boolean
  total_bids: number
  winner_alias: string
  ended_at: string
  settlement_status: string
}

/** GET /category/category_list */
export interface Category {
  categoryId: string
  categoryName: string
  description: string
  status: 'ACTIVE' | 'INACTIVE'
}

export interface CategoryListResponse {
  page: number
  size: number
  total: number
  items: Category[]
}

/** POST /watchlist/ · DELETE /watchlist/{auction_id} */
export interface WatchlistMutationResponse {
  message: string
  auction_id: string
}

/** GET /watchlist: phiên đang theo dõi, tab null = mọi trạng thái công khai */
export interface WatchlistParams {
  tab?: 'LIVE_NOW' | 'UPCOMING' | 'ENDED'
  page?: number
  page_size?: number
}
