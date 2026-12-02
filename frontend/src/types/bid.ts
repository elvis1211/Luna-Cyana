import type { Pagination } from './common'

export type BidStatus = 'LEADING' | 'OUTBID' | 'WON' | 'LOST' | 'CANCELLED'
/** PENDING: backend trả khi bid chưa có cọc đi kèm (required_amount = 0) */
export type DepositStatus = 'PENDING' | 'LOCKED' | 'HELD' | 'CLEARED' | 'REFUNDED' | 'FORFEITED'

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
  extended_bidding: boolean
  hammer_price: number | null
  deposit: { required_amount: number; status: DepositStatus }
  auto_bid: { is_active: boolean; max_bid_amount: number; bid_increment: number } | null
  /** Lô thắng đang chờ người bán bổ sung số đo đóng gói: hạn thanh toán chưa bắt đầu tính */
  awaiting_seller_data?: boolean
  /** Hạn thanh toán thật do backend tính (từ lúc đủ dữ liệu, theo cấu hình cửa sổ thanh toán); null khi chưa có hạn */
  payment_due_at?: string | null
  /** Lô thắng đã thanh toán xong phần còn lại: chỉ còn xem đơn, không thanh toán nữa */
  paid?: boolean
  /** Kết quả lô thắng đã bị huỷ, cọc đã hoàn: không thanh toán nữa */
  result_voided?: boolean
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
  /** Trong số won_awaiting_payment: lô chờ người bán bổ sung thông tin, đồng hồ thanh toán chưa chạy */
  won_awaiting_seller?: number
}

/** POST /bids/place-bid — body (header: Idempotency-Key) */
export interface PlaceBidPayload {
  auction_id: string
  bid_amount: number
  confirm_binding: true
  /** Bắt buộc khi bid_amount quá 5 lần giá hiện tại */
  confirm_high_amount?: boolean
}

export interface PlaceBidResponse {
  message: string
  bid_id: string
  auction_id: string
  bid_amount: number
  current_price: number
  is_leading: boolean
  next_minimum_bid: number
  auction_end_time: string
  extended: boolean
}

/** POST /auctions/{auction_id}/buy-now — body 200 (header: Idempotency-Key) */
export interface BuyNowResponse {
  message: string
  auction_id: string
  /** Giá chốt = giá Mua ngay */
  price: number
  /** Tiền cọc đã khoá được cấn trừ */
  deposit_applied: number
  /** Phần còn phải thanh toán = price − deposit_applied */
  remaining_amount: number
  /** Hạn thanh toán phần còn lại (24 giờ, BR-AUC-03) */
  /** null: người bán còn thiếu số đo đóng gói, hạn thanh toán chưa bắt đầu tính */
  payment_due_at: string | null
}

/** GET /bids/next-minimum?auction_id= */
export interface NextMinimumBid {
  auction_id: string
  current_price: number
  bid_increment: number
  next_minimum_bid: number
  suggested_bids: number[]
  auction_end_time: string
}

export type AuctionBidStatus = 'LEADING' | 'OUTBID' | 'CANCELLED'

/** Một dòng của GET /bids/?auction_id= (Bid log, mới nhất trước) */
export interface AuctionBid {
  bid_id: string
  bidder_alias: string
  bid_amount: number
  bid_time: string
  status: AuctionBidStatus
  is_mine: boolean
  is_auto_bid: boolean
}

export interface AuctionBidsParams {
  page?: number
  size?: number
}

export interface AuctionBidsResponse {
  auction_id: string
  total_bids: number
  data: AuctionBid[]
  pagination: Pagination
}
