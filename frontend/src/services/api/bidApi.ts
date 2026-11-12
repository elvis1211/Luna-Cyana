// Gọi API thật — Endpoint: /api/v1/bids
import type {
  AuctionBidsParams,
  AuctionBidsResponse,
  BidSummary,
  BuyNowResponse,
  MyBidsParams,
  MyBidsResponse,
  NextMinimumBid,
  PlaceBidPayload,
  PlaceBidResponse,
} from '../../types/bid'
import { request, toQuery } from './httpClient'

/** GET /bids/me?status=&keyword=&page=&size= */
export const myBids = (params?: MyBidsParams) =>
  request<MyBidsResponse>('GET', `/bids/me${toQuery({ ...params })}`)

/** GET /bids/me/summary */
export const mySummary = () => request<BidSummary>('GET', '/bids/me/summary')

/** GET /bids/next-minimum?auction_id= */
export const nextMinimum = (auction_id: string) =>
  request<NextMinimumBid>('GET', `/bids/next-minimum${toQuery({ auction_id })}`)

/** POST /bids/place-bid — Idempotency-Key giữ nguyên khi retry để BE trả lại bid gốc */
export const placeBid = (payload: PlaceBidPayload, idempotencyKey: string) =>
  request<PlaceBidResponse>('POST', '/bids/place-bid', payload, { 'Idempotency-Key': idempotencyKey })

/** POST /auctions/{auction_id}/buy-now — đóng phiên ngay tại giá Mua ngay (BR-BID-03); cần cọc đã khoá */
export const buyNow = (auctionId: string, idempotencyKey: string) =>
  request<BuyNowResponse>('POST', `/auctions/${encodeURIComponent(auctionId)}/buy-now`, undefined, { 'Idempotency-Key': idempotencyKey })

/** GET /bids/?auction_id=&page=&size= — Bid log của một auction, mới nhất trước */
export const history = (auction_id: string, params?: AuctionBidsParams) =>
  request<AuctionBidsResponse>('GET', `/bids/${toQuery({ auction_id, ...params })}`)
