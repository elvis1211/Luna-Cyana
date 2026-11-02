import type { Pagination } from './common'

export type AuctionReviewStatus = 'PENDING_REVIEW' | 'REJECTED'

/** Một dòng của GET /staff/auctions */
export interface AuctionReview {
  auction_id: string
  title: string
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
  status: string
  reject_reason: string | null
  reviewed_at: string | null
}

export interface AuctionReviewListParams {
  status?: AuctionReviewStatus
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
