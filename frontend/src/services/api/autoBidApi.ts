// Gọi API thật — Endpoint: /api/v1/auto-bids
import type { AutoBidDetail, AutoBidPayload, AutoBidResponse, DeactivateAutoBidResponse } from '../../types/autoBid'
import { request } from './httpClient'

/** PUT /auto-bids/{auction_id} — tạo hoặc cập nhật auto-bid (proxy bidding) */
export const upsert = (auctionId: string, payload: AutoBidPayload) =>
  request<AutoBidResponse>('PUT', `/auto-bids/${encodeURIComponent(auctionId)}`, payload)

/** GET /auto-bids/{auction_id} — 404 nếu user chưa bật auto-bid trên auction này */
export const get = (auctionId: string) =>
  request<AutoBidDetail>('GET', `/auto-bids/${encodeURIComponent(auctionId)}`)

/** DELETE /auto-bids/{auction_id} — tắt auto-bid, các bid đã đặt vẫn giữ hiệu lực */
export const deactivate = (auctionId: string) =>
  request<DeactivateAutoBidResponse>('DELETE', `/auto-bids/${encodeURIComponent(auctionId)}`)
