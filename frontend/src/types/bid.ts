import type { Pagination } from './common'

export type BidStatus = 'LEADING' | 'OUTBID' | 'WON' | 'LOST' | 'CANCELLED'
export type DepositStatus = 'LOCKED' | 'HELD' | 'CLEARED' | 'REFUNDED' | 'FORFEITED'

/** Một dòng của GET /bids/me — bid mới nhất của user trên từng auction */
export interface MyBid {
  bid_id: string
  auction_id: string
  product_id: string
  product_name: string
  image_url: string | null
  my_bid_amount: number
  current_price: number
  bid_increment: number
  start_price: number
  status: BidStatus
  end_time: string
  hammer_price: number | null
  deposit: { required_amount: number; status: DepositStatus }
  auto_bid: { is_active: boolean; max_bid_amount: number } | null
}

export interface MyBidsParams {
  status?: BidStatus
  keyword?: string
  page?: number
  size?: number
}

export interface MyBidsResponse {
  data: MyBid[]
  pagination: Pagination
}

/** GET /bids/me/summary */
export interface BidSummary {
  all: number
  active: number
  leading: number
  outbid: number
  won_awaiting_payment: number
  won: number
  lost: number
  cancelled: number
}
