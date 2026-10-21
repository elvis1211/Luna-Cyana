// MOCK API — Auction (dùng khi VITE_USE_MOCK_API=true)
import type {
  AuctionDetail,
  AuctionListResponse,
  AuctionSummary,
} from '../../types/auction'
import { ApiError } from '../apiError'
import { findMockLot, mockBidIncrement } from './liveAuctionMock'
import { mockDelay } from './mockUtils'

/** Phiên đấu giá + nơi lưu giữ theo danh mục của lot (hiển thị ở trang chi tiết lot) */
const SALEROOMS: Record<string, { name: string; vault: string }> = {
  'CAT-HOR': { name: 'Important Geneva Timepieces & Grand Complications', vault: 'Geneva Freeport Safe 07-A' },
  'CAT-PWC': { name: 'Post-War & Contemporary Evening Sale', vault: 'New York Fine Art Vault 3' },
  'CAT-IMP': { name: 'Impressionist & Modern Art Evening Sale', vault: 'London Bonded Store B-12' },
  'CAT-JEW': { name: 'Magnificent Jewels & Noble Gemstones', vault: 'Geneva Freeport Safe 11-C' },
  'CAT-AUT': { name: 'Rare Automobilia & Grand Prix Archives', vault: 'Monaco Climate Hall 2' },
  'CAT-LUX': { name: 'Handbags & Accessories Collector Sale', vault: 'Hong Kong Le Freeport Safe 4-F' },
  'CAT-CER': { name: 'Important Chinese Ceramics & Works of Art', vault: 'Hong Kong Le Freeport Safe 9-B' },
}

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
  // Lot của trang Live Auctions (AUC-1108, ...) — đọc trực tiếp lot trong bộ nhớ nên giá luôn mới nhất
  const lot = findMockLot(auctionId)
  if (lot) {
    const room = SALEROOMS[lot.category_id]
    return {
      auction_id: lot.auction_id,
      product_id: lot.product_id,
      seller_id: `SEL-${lot.category_id.slice(4)}`,
      starting_price: lot.starting_price,
      current_price: lot.current_price,
      bid_increment: mockBidIncrement(lot.current_price),
      status: lot.status,
      start_time: lot.start_time,
      end_time: lot.end_time,
      lot_number: lot.lot_number.padStart(3, '0'),
      auction_name: room?.name,
      vault_location: room?.vault,
      extended_minutes: lot.extended_minutes,
    }
  }
  const a = mockAuctions().find((x) => x.auction_id === auctionId)
  if (!a) throw new ApiError(404, 'Auction not found')
  return a
}
