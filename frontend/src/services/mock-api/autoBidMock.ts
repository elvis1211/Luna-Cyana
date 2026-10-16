// MOCK API — AutoBid (dùng khi VITE_USE_MOCK_API=true)
import type { AutoBidPayload, AutoBidResponse } from '../../types/autoBid'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'

export async function upsert(auctionId: string, payload: AutoBidPayload): Promise<AutoBidResponse> {
  await mockDelay()
  const { max_bid_amount, bid_increment } = payload
  if (!(max_bid_amount > 0) || !(bid_increment > 0)) throw new ApiError(400, 'Invalid data')
  return {
    message: 'Auto-bid updated',
    auto_bid_id: 'AB-001',
    auction_id: auctionId,
    max_bid_amount,
    bid_increment,
    status: 'ACTIVE',
  }
}
