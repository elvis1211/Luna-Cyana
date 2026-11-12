// MOCK API — Live Auctions (dùng khi VITE_USE_MOCK_API=true)
// Mô phỏng: /auction/auction_list, /auction/auction_tabs, /auction/auction_result/{id},
//           /category/category_list, /watchlist/
import { bidIncrementFor } from '../../utils/bidIncrement'
import type { AuctionStatus } from '../../types/auction'
import type {
  AuctionResult,
  AuctionTab,
  AuctionTabCounts,
  Category,
  CategoryListResponse,
  LiveAuctionFilters,
  LiveAuctionItem,
  LiveAuctionListParams,
  LiveAuctionListResponse,
  LotCondition,
  WatchlistMutationResponse,
  WatchlistResponse,
} from '../../types/liveAuction'
import { ApiError } from '../apiError'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

const MIN = 60_000
const H = 60 * MIN
const DAY = 24 * H
/** Mốc thời gian cố định lúc nạp module để đồng hồ đếm ngược chạy liên tục giữa các lần gọi */
const T0 = Date.now()
/** Lot kết thúc trong khoảng này được tính là "Ending Soon" */
const ENDING_SOON_MS = H
/** Lot ACTIVE có từ chừng này bid trở lên được tính là "Most Popular" */
const POPULAR_MIN_BIDS = 30

const CATEGORIES: Category[] = [
  { categoryId: 'CAT-HOR', categoryName: 'Haute Horlogerie', description: 'Rare and complicated timepieces', status: 'ACTIVE' },
  { categoryId: 'CAT-PWC', categoryName: 'Post-War & Contemporary Art', description: 'Post-war and contemporary works', status: 'ACTIVE' },
  { categoryId: 'CAT-IMP', categoryName: 'Impressionist & Modern', description: 'Impressionist and modern masters', status: 'ACTIVE' },
  { categoryId: 'CAT-JEW', categoryName: 'High Jewelry', description: 'Important jewels and gemstones', status: 'ACTIVE' },
  { categoryId: 'CAT-AUT', categoryName: 'Rare Automobilia', description: 'Collector motor cars', status: 'ACTIVE' },
  { categoryId: 'CAT-LUX', categoryName: 'Rare Luxury Goods', description: 'Handbags and accessories', status: 'ACTIVE' },
  { categoryId: 'CAT-CER', categoryName: 'Imperial Ceramics', description: 'Chinese works of art', status: 'ACTIVE' },
]

const categoryName = (id: string) => CATEGORIES.find((c) => c.categoryId === id)?.categoryName ?? ''

interface Seed {
  name: string
  category_id: string
  status: AuctionStatus
  price: number
  start: number
  bids: number
  /** ACTIVE: còn lại bao lâu · SCHEDULED: bao lâu nữa bắt đầu · ENDED: đã kết thúc bao lâu */
  offset: number
  extended?: number
  estimate?: [number, number]
}

// 12 lot đầu khớp thiết kế Figma (Live Auctions)
const SEEDS: Seed[] = [
  { name: "1971 Rolex Cosmograph Daytona Ref. 6263 'Big Red'", category_id: 'CAT-HOR', status: 'ACTIVE', price: 285_000, start: 190_000, bids: 24, offset: 2 * H + 14 * MIN + 9_000, extended: 5 },
  { name: 'Patek Philippe Ref. 2499 Perpetual Calendar Chronograph', category_id: 'CAT-HOR', status: 'ACTIVE', price: 1_850_000, start: 1_200_000, bids: 41, offset: 5 * H + 41 * MIN + 20_000 },
  { name: "Jean-Michel Basquiat 'Untitled Crown' (1982)", category_id: 'CAT-PWC', status: 'ACTIVE', price: 4_200_000, start: 2_500_000, bids: 58, offset: 24 * MIN + 10_000 },
  { name: 'Cartier Art Deco Colombian Emerald Brooch c.1928', category_id: 'CAT-JEW', status: 'ACTIVE', price: 460_000, start: 320_000, bids: 19, offset: 3 * H + 52 * MIN + 14_000 },
  { name: '1962 Ferrari 250 GTO Scaglietti Berlinetta Series I', category_id: 'CAT-AUT', status: 'ACTIVE', price: 18_400_000, start: 12_000_000, bids: 36, offset: 8 * H + 19 * MIN + 45_000 },
  { name: 'Burmese Pigeon Blood Ruby Ring 8.50ct Platinum', category_id: 'CAT-JEW', status: 'SCHEDULED', price: 750_000, start: 750_000, bids: 14, offset: 1 * DAY + 8 * H, estimate: [900_000, 1_400_000] },
  { name: 'Hermès Birkin 25 Himalayan Niloticus Crocodile', category_id: 'CAT-LUX', status: 'ACTIVE', price: 310_000, start: 180_000, bids: 32, offset: 6 * H + 2 * MIN + 30_000 },
  { name: 'Imperial Qianlong Cobalt Blue & Gold Gilt Lotus Vase', category_id: 'CAT-CER', status: 'SCHEDULED', price: 1_450_000, start: 1_450_000, bids: 22, offset: 2 * DAY + 11 * H, estimate: [1_600_000, 2_800_000] },
  { name: 'Audemars Piguet Royal Oak Openworked Perpetual Calendar', category_id: 'CAT-HOR', status: 'ACTIVE', price: 390_000, start: 280_000, bids: 17, offset: 4 * H + 37 * MIN + 18_000 },
  { name: "Claude Monet 'Nymphéas' Oil on Canvas Study c.1914", category_id: 'CAT-IMP', status: 'SCHEDULED', price: 5_500_000, start: 5_500_000, bids: 31, offset: 3 * DAY + 14 * H, estimate: [6_000_000, 9_500_000] },
  { name: '1955 Mercedes-Benz 300 SL Gullwing Coupe', category_id: 'CAT-AUT', status: 'ENDED', price: 1_920_000, start: 1_100_000, bids: 48, offset: 2 * H },
  { name: 'Harry Winston 12.04ct Fancy Vivid Pink Diamond', category_id: 'CAT-JEW', status: 'ENDED', price: 9_650_000, start: 6_000_000, bids: 62, offset: 5 * H },
]

const LOT_NUMBERS = [104, 108, 201, 312, 515, 340, 422, 188, 114, 209, 503, 399]
const CONDITIONS: LotCondition[] = ['EXCELLENT', 'VERY_GOOD', 'GOOD']

// 86 lot: 42 Live · 28 Upcoming · 16 Ended (khớp thiết kế "12 of 86 curated lots")
const TOTAL = 86
const EXTRA_LIVE = 35
const EXTRA_UPCOMING = 25

function buildLots(): LiveAuctionItem[] {
  const lots: LiveAuctionItem[] = []
  for (let i = 0; i < TOTAL; i++) {
    const seed = SEEDS[i % SEEDS.length]
    const round = Math.floor(i / SEEDS.length)
    const j = i - SEEDS.length
    // Lot 1–12 giữ nguyên thiết kế, các lot còn lại xoay vòng trạng thái để có đủ dữ liệu cho các tab
    const status: AuctionStatus =
      i < SEEDS.length ? seed.status : j < EXTRA_LIVE ? 'ACTIVE' : j < EXTRA_LIVE + EXTRA_UPCOMING ? 'SCHEDULED' : 'ENDED'
    const factor = 1 + round * 0.06
    const price = Math.round((seed.price * factor) / 5_000) * 5_000
    const start = Math.round((seed.start * factor) / 5_000) * 5_000
    const bids = i < SEEDS.length ? seed.bids : 6 + ((i * 7) % 52)

    let startTime: number
    let endTime: number
    if (i < SEEDS.length) {
      if (status === 'ACTIVE') {
        endTime = T0 + seed.offset
        startTime = endTime - 3 * DAY
      } else if (status === 'SCHEDULED') {
        startTime = T0 + seed.offset
        endTime = startTime + 3 * DAY
      } else {
        endTime = T0 - seed.offset
        startTime = endTime - 3 * DAY
      }
    } else if (status === 'ACTIVE') {
      // 6 lot đầu kết thúc trong vòng 1 giờ -> tổng cộng 7 lot "Ending Soon"
      endTime = T0 + (j < 6 ? (9 + j * 8) * MIN : H + j * 37 * MIN) + ((i * 13) % 60) * 1_000
      startTime = endTime - 3 * DAY
    } else if (status === 'SCHEDULED') {
      startTime = T0 + 5 * H + (j - EXTRA_LIVE) * 9 * H
      endTime = startTime + 3 * DAY
    } else {
      endTime = T0 - (j - EXTRA_LIVE - EXTRA_UPCOMING + 1) * DAY
      startTime = endTime - 3 * DAY
    }

    const scheduled = status === 'SCHEDULED'
    const ended = status === 'ENDED'
    const lotNo = i < LOT_NUMBERS.length ? LOT_NUMBERS[i] : 520 + i * 3
    lots.push({
      auction_id: `AUC-${1000 + lotNo}`,
      product_id: `PRD-${String(9000 + i).padStart(4, '0')}`,
      lot_number: String(lotNo),
      product_name: seed.name,
      category_id: seed.category_id,
      category_name: categoryName(seed.category_id),
      image_url: MOCK_PRODUCT_IMAGE,
      condition: CONDITIONS[i % CONDITIONS.length],
      status,
      current_price: scheduled ? start : price,
      starting_price: scheduled ? price : start,
      start_time: new Date(startTime).toISOString(),
      end_time: new Date(endTime).toISOString(),
      bid_count: scheduled ? 0 : bids,
      extended_minutes: status === 'ACTIVE' ? (seed.extended ?? 0) : 0,
      estimate_low: scheduled ? (seed.estimate?.[0] ?? Math.round(price * 1.2)) : null,
      estimate_high: scheduled ? (seed.estimate?.[1] ?? Math.round(price * 1.9)) : null,
      pre_registrations: scheduled ? bids : 0,
      hammer_price: ended ? price : null,
      // Một phần ba số lot có giá Mua ngay ≈ 1,6 lần giá hiện tại (làm tròn lên bội 10.000đ)
      buy_now_price: !ended && i % 3 === 0 ? Math.ceil((price * 1.6) / 10_000) * 10_000 : null,
      is_watchlisted: false,
    })
  }
  return lots
}

const LOTS = buildLots()
/** Watchlist của người dùng mock (giữ trong bộ nhớ trong suốt phiên) */
const WATCHLIST = new Set<string>(['AUC-1201'])

const isEndingSoon = (a: LiveAuctionItem, now: number) => {
  const left = Date.parse(a.end_time) - now
  return a.status === 'ACTIVE' && left > 0 && left <= ENDING_SOON_MS
}
const isPopular = (a: LiveAuctionItem) => a.status === 'ACTIVE' && a.bid_count >= POPULAR_MIN_BIDS

function matchFilters(a: LiveAuctionItem, f: LiveAuctionFilters): boolean {
  const kw = f.keyword?.trim().toLowerCase()
  const price = a.hammer_price ?? a.current_price
  return (
    (!kw || `${a.product_name} ${a.category_name} lot #${a.lot_number}`.toLowerCase().includes(kw)) &&
    (!f.category_id || a.category_id === f.category_id) &&
    (f.min_price === undefined || price >= f.min_price) &&
    (f.max_price === undefined || price <= f.max_price) &&
    (!f.condition || a.condition === f.condition)
  )
}

function matchTab(a: LiveAuctionItem, tab: AuctionTab, now: number): boolean {
  switch (tab) {
    case 'LIVE_NOW':
      return a.status === 'ACTIVE'
    case 'ENDING_SOON':
      return isEndingSoon(a, now)
    case 'UPCOMING':
      return a.status === 'SCHEDULED'
    case 'MOST_POPULAR':
      return isPopular(a)
    case 'ENDED':
      return a.status === 'ENDED'
  }
}

/** Thứ tự trạng thái khi sort "Ending soonest": đang chạy -> sắp mở -> đã kết thúc */
const STATUS_ORDER: Record<AuctionStatus, number> = { ACTIVE: 0, SCHEDULED: 1, ENDED: 2, CANCELLED: 3 }

export async function list(params: LiveAuctionListParams = {}): Promise<LiveAuctionListResponse> {
  await mockDelay()
  const { tab, sort = 'ENDING_SOONEST', page = 1, page_size = 12, ...filters } = params
  if (page < 1 || page_size < 1) throw new ApiError(400, 'Bộ lọc không hợp lệ')
  const now = Date.now()
  const items = LOTS.filter((a) => matchFilters(a, filters) && (!tab || matchTab(a, tab, now)))

  const time = (a: LiveAuctionItem) => Date.parse(a.status === 'SCHEDULED' ? a.start_time : a.end_time)
  items.sort((a, b) => {
    switch (sort) {
      case 'PRICE_DESC':
        return b.current_price - a.current_price
      case 'PRICE_ASC':
        return a.current_price - b.current_price
      case 'MOST_BIDS':
        return b.bid_count - a.bid_count
      case 'NEWLY_LISTED':
        return Date.parse(b.start_time) - Date.parse(a.start_time)
      default:
        if (STATUS_ORDER[a.status] !== STATUS_ORDER[b.status]) {
          // Giữ đúng thứ tự xuất hiện trong thiết kế cho trang đầu (không lọc theo tab)
          return tab ? STATUS_ORDER[a.status] - STATUS_ORDER[b.status] : LOTS.indexOf(a) - LOTS.indexOf(b)
        }
        return a.status === 'ENDED' ? time(b) - time(a) : time(a) - time(b)
    }
  })

  const start = (page - 1) * page_size
  return {
    items: items.slice(start, start + page_size).map((a) => ({ ...a, is_watchlisted: WATCHLIST.has(a.auction_id) })),
    page,
    page_size,
    total: items.length,
  }
}

/** Trending Lots (mock): lot ACTIVE nhiều bid nhất — xấp xỉ Trending Score của BE */
export async function trendingLots(limit = 6): Promise<LiveAuctionListResponse> {
  await mockDelay()
  if (limit < 1 || limit > 12) throw new ApiError(400, 'Tham số không hợp lệ')
  const items = LOTS.filter((a) => a.status === 'ACTIVE')
    .sort((a, b) => b.bid_count - a.bid_count)
    .slice(0, limit)
    .map((a) => ({ ...a, is_watchlisted: WATCHLIST.has(a.auction_id) }))
  return { items, page: 1, page_size: limit, total: items.length }
}

export async function tabCounts(filters: LiveAuctionFilters = {}): Promise<AuctionTabCounts> {
  await mockDelay()
  const now = Date.now()
  const lots = LOTS.filter((a) => matchFilters(a, filters))
  const count = (tab: AuctionTab) => lots.filter((a) => matchTab(a, tab, now)).length
  return {
    live_now: count('LIVE_NOW'),
    ending_soon: count('ENDING_SOON'),
    upcoming: count('UPCOMING'),
    most_popular: count('MOST_POPULAR'),
    ended: count('ENDED'),
  }
}

export async function result(auctionId: string): Promise<AuctionResult> {
  await mockDelay()
  const a = LOTS.find((x) => x.auction_id === auctionId)
  if (!a) throw new ApiError(404, 'Không tìm thấy phiên đấu giá')
  if (a.status !== 'ENDED' || a.hammer_price === null) throw new ApiError(409, 'Phiên chưa kết thúc')
  return {
    auction_id: a.auction_id,
    status: 'ENDED',
    hammer_price: a.hammer_price,
    reserve_met: true,
    total_bids: a.bid_count,
    winner_alias: `Paddle #${100 + ((Number(a.lot_number) * 7) % 300)}`,
    ended_at: a.end_time,
    settlement_status: Date.parse(a.end_time) < Date.now() - DAY ? 'SETTLED' : 'AWAITING_PAYMENT',
  }
}

export async function categories(): Promise<CategoryListResponse> {
  await mockDelay()
  return { page: 1, size: 100, total: CATEGORIES.length, items: CATEGORIES }
}

export async function watchlist(params: { status?: string; page?: number; size?: number } = {}): Promise<WatchlistResponse> {
  await mockDelay()
  const { page = 1, size = 12 } = params
  const all = LOTS.filter((a) => WATCHLIST.has(a.auction_id))
  return {
    data: all.slice((page - 1) * size, page * size).map((a) => ({
      auction_id: a.auction_id,
      product_name: a.product_name,
      image_url: a.image_url,
      current_price: a.current_price,
      status: a.status,
      end_time: a.end_time,
    })),
    pagination: { page, size, total_items: all.length, total_pages: Math.max(1, Math.ceil(all.length / size)) },
  }
}

export async function addToWatchlist(auctionId: string): Promise<WatchlistMutationResponse> {
  await mockDelay()
  if (!LOTS.some((a) => a.auction_id === auctionId)) throw new ApiError(404, 'Không tìm thấy phiên đấu giá')
  const existed = WATCHLIST.has(auctionId)
  WATCHLIST.add(auctionId)
  return { message: existed ? 'Already in watchlist' : 'Added to watchlist', auction_id: auctionId }
}

export async function removeFromWatchlist(auctionId: string): Promise<WatchlistMutationResponse> {
  await mockDelay()
  if (!WATCHLIST.delete(auctionId)) throw new ApiError(404, 'Phiên không nằm trong danh sách theo dõi')
  return { message: 'Removed from watchlist', auction_id: auctionId }
}

// ── Dùng chung cho bidMock / depositMock (không phải endpoint) ──

/** Lot trong bộ nhớ (tham chiếu thật — sửa trực tiếp để danh sách phản ánh bid mới) */
export const findMockLot = (auctionId: string) => LOTS.find((a) => a.auction_id === auctionId)

/** Lot chứa sản phẩm này (mỗi sản phẩm chỉ thuộc một lot) */
export const findMockLotByProduct = (productId: string) => LOTS.find((a) => a.product_id === productId)

/** Bước giá của lot: 5% giá khởi điểm (BR-BID-01), cố định suốt phiên */
export function mockBidIncrement(lot: { starting_price: number }): number {
  return bidIncrementFor(lot.starting_price)
}

/** Tiền cọc = 10% giá khởi điểm (BR-DEP-01). Quy tắc làm tròn còn chờ chốt (OPEN-06) nên chỉ làm tròn tới đồng. */
export const mockRequiredDeposit = (startingPrice: number) => Math.round(startingPrice * 0.1)
