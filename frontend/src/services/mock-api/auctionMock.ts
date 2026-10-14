// MOCK API — Auction (dùng khi VITE_USE_MOCK_API=true)
import type {
  AuctionDetail,
  AuctionListResponse,
  AuctionSummary,
} from '../../types/auction'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'

function mockAuctions(): AuctionDetail[] {
  const now = Date.now()
  const H = 3_600_000
  const iso = (t: number) => new Date(t).toISOString()
  return [
    { auction_id: 'AUC001', product_id: 'PRD001', seller_id: 'SEL001', starting_price: 1_200_000_000, current_price: 1_850_000_000, bid_increment: 50_000_000, status: 'ACTIVE', start_time: iso(now - 10 * H), end_time: iso(now + 2 * H + 14 * 60_000 + 37_000) },
    { auction_id: 'AUC002', product_id: 'PRD002', seller_id: 'SEL001', starting_price: 2_000_000_000, current_price: 3_420_000_000, bid_increment: 100_000_000, status: 'ACTIVE', start_time: iso(now - 6 * H), end_time: iso(now + 5 * H + 42 * 60_000) },
    { auction_id: 'AUC003', product_id: 'PRD003', seller_id: 'SEL002', starting_price: 500_000_000, current_price: 890_000_000, bid_increment: 20_000_000, status: 'ACTIVE', start_time: iso(now - 3 * H), end_time: iso(now + 8 * H + 19 * 60_000) },
    { auction_id: 'AUC004', product_id: 'PRD004', seller_id: 'SEL002', starting_price: 4_500_000_000, current_price: 4_500_000_000, bid_increment: 100_000_000, status: 'SCHEDULED', start_time: iso(now + 24 * H), end_time: iso(now + 48 * H) },
  ]
}

export async function list(): Promise<AuctionListResponse> {
  await mockDelay()
  const items: AuctionSummary[] = mockAuctions().map((a) => ({
    auction_id: a.auction_id,
    product_id: a.product_id,
    current_price: a.current_price,
    status: a.status,
    end_time: a.end_time,
  }))
  return { items, page: 1, page_size: 20, total: items.length }
}

export async function detail(auctionId: string): Promise<AuctionDetail> {
  await mockDelay()
  const a = mockAuctions().find((x) => x.auction_id === auctionId)
  if (!a) throw new ApiError(404, 'Auction not found')
  return a
}
