// Gọi API thật — Endpoint: /api/v1/bids
import type {
  BidSummary,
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
