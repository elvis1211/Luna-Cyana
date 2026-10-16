// Gọi API thật — Endpoint: /api/v1/auto-bids
import type { AutoBidPayload, AutoBidResponse } from '../../types/autoBid'
import { request } from './httpClient'

/** PUT /auto-bids/{auction_id} — tạo hoặc cập nhật auto-bid (proxy bidding) */
export const upsert = (auctionId: string, payload: AutoBidPayload) =>
  request<AutoBidResponse>('PUT', `/auto-bids/${encodeURIComponent(auctionId)}`, payload)
