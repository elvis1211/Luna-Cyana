import type { Pagination } from './common'

export type AuctionReviewStatus = 'PENDING_REVIEW' | 'REJECTED'

/** Một dòng của GET /staff/auctions */
export interface AuctionReview {
  auction_id: string
  product_name: string
  category: string | null
  brand: string | null
  seller_name: string | null
  description: string | null
  image_urls: string[]
  starting_price: number
  buy_now_price: number | null
  reserve_price: number | null
  start_time: string
  end_time: string
  created_at: string
  /** Giờ gửi duyệt (UTC); null với dữ liệu cũ chưa có — khi đó dùng created_at */
  submitted_at: string | null
  status: string
  reject_reason: string | null
  reviewed_at: string | null
}

/** Thông tin seller trong GET /staff/auctions/{id}; chưa có điểm uy tín nên không có trường đó */
export interface AuctionSellerInfo {
  seller_id: string
  name: string | null
  /** null khi seller chưa có dòng đánh giá (khi đó rating_count = 0) */
  rating_score: number | null
  rating_count: number
  /** Đã gồm cả phiên đang xét */
  total_auctions: number
  cancelled_auctions: number
}

/** GET /staff/auctions/{id} — chỉ endpoint chi tiết có các trường này (list/approve/reject thì không) */
export interface AuctionReviewDetail extends AuctionReview {
  bid_increment: number
  required_deposit: number
  /** null khi sản phẩm không có chủ kho */
  seller: AuctionSellerInfo | null
}

export interface AuctionReviewListParams {
  status?: AuctionReviewStatus
  /** ID phiên chính xác (123 / AUC-123) hoặc một phần tên sản phẩm; tối đa 100 ký tự */
  keyword?: string
  categoryId?: string
  /** Một phần tên seller; tối đa 100 ký tự */
  seller?: string
  /** yyyy-MM-dd theo giờ Việt Nam, gồm cả hai đầu */
  submittedFrom?: string
  submittedTo?: string
  page?: number
  size?: number
}

export interface AuctionReviewListResponse {
  data: AuctionReview[]
  pagination: Pagination
}

/** GET /staff/auctions/summary */
export interface AuctionReviewSummary {
  pending_review: number
  approved_today: number
  rejected_today: number
}
