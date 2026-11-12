// MOCK API — Auction (dùng khi VITE_USE_MOCK_API=true)
import type {
  AuctionDetail,
  AuctionListResponse,
  AuctionSummary,
  HomeStats,
  RecentResultItem,
  RecentResultsResponse,
  SellerProfile,
} from '../../types/auction'
import { ApiError } from '../apiError'
import { findMockLot, mockBidIncrement } from './liveAuctionMock'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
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

/** Hồ sơ seller demo cho mock API (dữ liệu minh hoạ, không phải người thật) */
const MOCK_SELLER: SellerProfile = {
  name: 'Maison Aurelius Consignments',
  verified: true,
  reputation_score: 96,
  rating: 4.8,
  review_count: 214,
  completed_sales: 487,
  member_since: '2021-03-01T00:00:00Z',
  reviews: [
    { reviewer: 'Paddle 5521', rating: 5, comment: 'Exactly as described. Packed carefully and shipped within two days.', date: '2026-10-12T00:00:00Z' },
    { reviewer: 'Paddle 3087', rating: 5, comment: 'Clear photos and honest condition notes. Would buy again.', date: '2026-09-28T00:00:00Z' },
    { reviewer: 'Paddle 7740', rating: 4, comment: 'Good communication, delivery took a little longer than expected.', date: '2026-09-03T00:00:00Z' },
  ],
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
      seller: MOCK_SELLER,
      starting_price: lot.starting_price,
      current_price: lot.current_price,
      bid_increment: mockBidIncrement(lot),
      buy_now_price: lot.buy_now_price ?? null,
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
  if (!a) throw new ApiError(404, 'Không tìm thấy phiên đấu giá')
  return a
}

/** Các lot đã bán (khối Recently Realized Sales) — mới chốt trước */
const RECENT_RESULTS: RecentResultItem[] = [
  { auction_id: 'AUC-114', product_id: 'PRD-114', lot_number: '114', product_name: 'Patek Philippe Ref. 2499 First Series', category_name: 'Haute Horlogerie', description: 'Perpetual calendar chronograph, manufactured 1951. Archive extract confirming original sale.', image_url: MOCK_PRODUCT_IMAGE, hammer_price: 2_150_000, sold_at: '2025-01-19T16:00:00Z' },
  { auction_id: 'AUC-088', product_id: 'PRD-088', lot_number: '088', product_name: 'Yves Klein, Anthropométrie', category_name: 'Post-War Art', description: 'Pure pigment and synthetic resin on paper laid down on canvas, 1960.', image_url: null, hammer_price: 4_800_000, sold_at: '2024-12-04T16:00:00Z' },
  { auction_id: 'AUC-029', product_id: 'PRD-029', lot_number: '029', product_name: '14.22ct Fancy Vivid Blue Diamond Ring', category_name: 'Rare Gems', description: 'Type IIb internally flawless ocean blue diamond accompanied by GIA report.', image_url: null, hammer_price: 7_250_000, sold_at: '2024-11-14T16:00:00Z' },
  { auction_id: 'AUC-063', product_id: 'PRD-063', lot_number: '063', product_name: 'Roman Imperial Marble Torso', category_name: 'Classical Antiquities', description: '1st Century AD, carved Parian marble representing Dionysus.', image_url: null, hammer_price: 620_000, sold_at: '2024-10-18T16:00:00Z' },
]

export async function recentResults(limit = 4): Promise<RecentResultsResponse> {
  await mockDelay()
  if (limit < 1 || limit > 12) throw new ApiError(400, 'Tham số không hợp lệ')
  return { items: RECENT_RESULTS.slice(0, limit) }
}

/** Mock: không lưu lượt xem */
export async function recordView(auctionId: string): Promise<void> {
  void auctionId
  await mockDelay()
}

export async function homeStats(): Promise<HomeStats> {
  await mockDelay()
  return { lifetime_sales_volume: 1_420_000_000, realized_lots: RECENT_RESULTS.length, collectors: 42 }
}
