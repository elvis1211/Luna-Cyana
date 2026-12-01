export type AuctionStatus = 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELLED' | 'UNSOLD'

export interface AuctionSummary {
  auction_id: string
  product_id: string
  current_price: number
  status: AuctionStatus
  end_time: string
}

/** Hồ sơ seller hiển thị trên trang lot — mọi trường đều tuỳ chọn, BE chưa trả thì UI chỉ hiện phần có dữ liệu */
export interface SellerReview {
  reviewer: string
  rating: number
  comment: string
  date: string
}

export interface SellerProfile {
  name: string
  avatar_url?: string | null
  verified?: boolean
  /** Điểm uy tín 0–100 */
  reputation_score?: number
  /** Điểm đánh giá trung bình 0–5 */
  rating?: number
  review_count?: number
  completed_sales?: number
  member_since?: string
  reviews?: SellerReview[]
}

export interface AuctionDetail extends AuctionSummary {
  seller_id: string
  seller?: SellerProfile
  starting_price: number
  bid_increment: number
  start_time: string
  /** Giá Mua ngay (tuỳ chọn, BR-AUC-01/BR-BID-03); null/thiếu = phiên không có Mua ngay */
  buy_now_price?: number | null
  /** Người thắng đang chờ người bán bổ sung dữ liệu (số đo đóng gói): chưa tính giờ thanh toán */
  awaiting_seller_data?: boolean
  /** Hạn thanh toán của người thắng; null khi chưa có người thắng hoặc đang chờ người bán */
  payment_due_at?: string | null
  /** Kết quả lô đã bị huỷ (sản phẩm không còn được bán), cọc người thắng đã hoàn 100%; không thanh toán nữa */
  result_voided?: boolean
  // ── Trường hiển thị cho trang lot (chưa có trong API_LIST_FULL — BE có thể trả thêm, FE coi là tuỳ chọn) ──
  /** Số lot trong phiên, VD "042" */
  lot_number?: string
  /** Tên phiên đấu giá, VD "Important Geneva Timepieces & Grand Complications" */
  auction_name?: string
  /** Nơi lưu giữ lot, VD "Geneva Freeport Safe 07-A" */
  vault_location?: string
  /** Số phút đã gia hạn anti-sniping */
  extended_minutes?: number
  /** PREMIUM: hàng đã về kho Luna Cyana và được kiểm tra; ONLINE: người bán tự giữ hàng */
  service_type?: 'PREMIUM' | 'ONLINE'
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

/** Một lot đã bán — GET /auction/recent_results (khối Recently Realized Sales trên trang chủ) */
export interface RecentResultItem {
  auction_id: string
  product_id: string
  lot_number: string
  product_name: string
  category_name: string
  description: string | null
  image_url: string | null
  hammer_price: number
  sold_at: string
}

export interface RecentResultsResponse {
  items: RecentResultItem[]
}

/** GET /auction/home_stats — thanh thống kê cuối trang chủ */
export interface HomeStats {
  lifetime_sales_volume: number
  realized_lots: number
  collectors: number
}
