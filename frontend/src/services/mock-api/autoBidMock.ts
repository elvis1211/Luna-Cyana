// MOCK API — AutoBid (dùng khi VITE_USE_MOCK_API=true)
// Mô phỏng: PUT / GET / DELETE /auto-bids/{auction_id}
// Lot trên Live Auctions / trang chi tiết lot dùng engine auto-bid trong bidMock;
// các auction còn lại (dòng của My Bids) dùng dữ liệu My Bids như trước.
import type { AutoBidDetail, AutoBidPayload, AutoBidResponse, DeactivateAutoBidResponse } from '../../types/autoBid'
import { ApiError } from '../apiError'
import {
  applyMockAutoBid,
  deactivateMockLotAutoBid,
  deactivateMockSeedAutoBid,
  getMockLotAutoBid,
  getMockSeedAutoBid,
  upsertMockLotAutoBid,
} from './bidMock'
import { mockDelay } from './mockUtils'

export async function upsert(auctionId: string, payload: AutoBidPayload): Promise<AutoBidResponse> {
  await mockDelay()
  const { max_bid_amount, confirm_high_amount } = payload
  if (!(max_bid_amount > 0)) throw new ApiError(400, 'Dữ liệu không hợp lệ')

  const lot = upsertMockLotAutoBid(auctionId, max_bid_amount, confirm_high_amount)
  if (lot) {
    return {
      message: lot.created ? 'Auto-bid created' : 'Auto-bid updated',
      auto_bid_id: lot.auto_bid_id,
      auction_id: auctionId,
      max_bid_amount,
      bid_increment: lot.bid_increment,
      status: 'ACTIVE',
    }
  }

  const bid_increment = applyMockAutoBid(auctionId, max_bid_amount, confirm_high_amount) // cập nhật dữ liệu mock như backend thật
  return {
    message: 'Auto-bid updated',
    auto_bid_id: 'AB-001',
    auction_id: auctionId,
    max_bid_amount,
    bid_increment,
    status: 'ACTIVE',
  }
}

export async function get(auctionId: string): Promise<AutoBidDetail> {
  await mockDelay()
  const lot = getMockLotAutoBid(auctionId)
  const found = lot === undefined ? getMockSeedAutoBid(auctionId) : lot
  if (!found) throw new ApiError(404, 'Không tìm thấy auto-bid')
  return found
}

export async function deactivate(auctionId: string): Promise<DeactivateAutoBidResponse> {
  await mockDelay()
  const lot = deactivateMockLotAutoBid(auctionId)
  const done = lot === undefined ? deactivateMockSeedAutoBid(auctionId) : lot
  if (!done) throw new ApiError(404, 'Không tìm thấy auto-bid')
  return { message: 'Auto-bid deactivated', auction_id: auctionId }
}
