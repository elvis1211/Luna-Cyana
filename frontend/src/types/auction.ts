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
