// MOCK API — Bid (dùng khi VITE_USE_MOCK_API=true)
import type {
  BidStatus,
  BidSummary,
  DepositStatus,
  MyBid,
  MyBidsParams,
  MyBidsResponse,
  NextMinimumBid,
  PlaceBidPayload,
  PlaceBidResponse,
} from '../../types/bid'
import { ApiError } from '../apiError'
import { isMockDepositRegistered } from './depositMock'
import { findMockLot, mockBidIncrement } from './liveAuctionMock'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

const H = 3_600_000
const D = 24 * H
const hms = (h: number, m: number, s: number) => h * H + m * 60_000 + s * 1000

interface Seed {
  auction: string
  product: string
  name: string
  mine: number
  current: number
  inc: number
  start: number
  status: BidStatus
  /** end_time = now + endIn (âm = đã kết thúc) */
  endIn: number
  hammer?: number
  deposit: DepositStatus
  autoMax?: number
}

// Thứ tự = bid mới nhất trước. 5 dòng đầu khớp thiết kế (Won 1 · Leading 2 · Outbid 2),
// các dòng sau là lịch sử cũ (Lost / Cancelled) để có đủ dữ liệu phân trang.
const SEEDS: Seed[] = [
  { auction: 'AUC-10482', product: 'PRD-6263', name: '1971 Rolex Cosmograph Daytona', mine: 417_000, current: 417_000, inc: 5_000, start: 250_000, status: 'WON', endIn: -3 * D, hammer: 417_000, deposit: 'HELD' },
  { auction: 'AUC-10513', product: 'PRD-2499', name: 'Patek Philippe Ref. 2499 Perpetual Calendar', mine: 1_850_000, current: 1_850_000, inc: 50_000, start: 1_200_000, status: 'LEADING', endIn: hms(4, 12, 38), deposit: 'LOCKED', autoMax: 2_200_000 },
  { auction: 'AUC-10496', product: 'PRD-5402', name: 'Audemars Piguet Royal Oak "Jumbo" 5402', mine: 86_500, current: 88_500, inc: 2_000, start: 60_000, status: 'OUTBID', endIn: hms(11, 45, 2), deposit: 'LOCKED' },
  { auction: 'AUC-10471', product: 'PRD-1921', name: 'Cartier Tank Cintrée 1921', mine: 58_200, current: 61_000, inc: 1_000, start: 40_000, status: 'OUTBID', endIn: hms(22, 3, 11), deposit: 'LOCKED' },
  { auction: 'AUC-10520', product: 'PRD-1965', name: 'Omega Speedmaster "Ed White" 1965', mine: 34_750, current: 34_750, inc: 250, start: 20_000, status: 'LEADING', endIn: hms(1, 8, 44), deposit: 'LOCKED', autoMax: 40_000 },

  { auction: 'AUC-10388', product: 'PRD-0222', name: 'Vacheron Constantin Historiques 222', mine: 42_000, current: 47_500, inc: 500, start: 30_000, status: 'LOST', endIn: -6 * D, hammer: 47_500, deposit: 'REFUNDED' },
  { auction: 'AUC-10361', product: 'PRD-1931', name: 'Jaeger-LeCoultre Reverso Tribute 1931', mine: 18_900, current: 21_000, inc: 250, start: 12_000, status: 'LOST', endIn: -9 * D, hammer: 21_000, deposit: 'REFUNDED' },
  { auction: 'AUC-10340', product: 'PRD-3010', name: 'F.P. Journe Chronomètre Bleu', mine: 29_000, current: 31_500, inc: 500, start: 18_000, status: 'LOST', endIn: -12 * D, hammer: 31_500, deposit: 'REFUNDED' },
  { auction: 'AUC-10297', product: 'PRD-4040', name: 'A. Lange & Söhne Datograph Perpetual', mine: 96_000, current: 104_000, inc: 2_000, start: 70_000, status: 'LOST', endIn: -17 * D, hammer: 104_000, deposit: 'REFUNDED' },
  { auction: 'AUC-10255', product: 'PRD-5441', name: 'IWC Portugieser Ref. 5441', mine: 12_400, current: 14_200, inc: 200, start: 8_000, status: 'LOST', endIn: -21 * D, hammer: 14_200, deposit: 'REFUNDED' },
  { auction: 'AUC-10214', product: 'PRD-5990', name: 'Breguet Classique Grande Complication', mine: 210_000, current: 210_000, inc: 5_000, start: 150_000, status: 'CANCELLED', endIn: -25 * D, deposit: 'REFUNDED' },
  { auction: 'AUC-10188', product: 'PRD-3646', name: 'Panerai Radiomir Ref. 3646', mine: 9_800, current: 9_800, inc: 200, start: 6_000, status: 'CANCELLED', endIn: -30 * D, deposit: 'REFUNDED' },
]

// Bid thắng nhưng chưa thanh toán (chỉ dùng cho số liệu summary)
const AWAITING_PAYMENT = new Set(['AUC-10482'])

// Dữ liệu sống trong bộ nhớ: auto-bid sửa trực tiếp ở đây nên myBids/mySummary trả về số mới
// (tải lại cả trang -> module nạp lại -> quay về SEEDS)
const state: Seed[] = SEEDS.map((s) => ({ ...s }))

/**
 * Giả lập engine auto-bid của backend (cùng luật validate như PUT /auto-bids/{auction_id}):
 * đang OUTBID mà trần đủ cao thì đặt min(trần, giá hiện tại + max(bước của bạn, bước auction)) và thành LEADING.
 */
export function applyMockAutoBid(auctionId: string, max: number, inc: number): void {
  const s = state.find((x) => x.auction === auctionId)
  if (!s) throw new ApiError(404, 'Auction not found')
  if (s.status !== 'LEADING' && s.status !== 'OUTBID')
    throw new ApiError(410, 'Auction has not started or has already ended')
  if (inc < s.inc) throw new ApiError(400, "bid_increment must be at least the auction's minimum increment")
  if (max < s.current + s.inc) throw new ApiError(400, 'max_bid_amount is lower than the next minimum bid')

  s.autoMax = max
  if (s.status === 'OUTBID') {
    const amount = Math.min(max, s.current + Math.max(inc, s.inc))
    s.mine = amount
    s.current = amount
    s.status = 'LEADING'
  }
}

function mockBids(): MyBid[] {
  const now = Date.now()
  return state.map((s, i) => ({
    bid_id: `BID-${String(100 - i).padStart(3, '0')}`,
    auction_id: s.auction,
    product_id: s.product,
    product_name: s.name,
    image_url: MOCK_PRODUCT_IMAGE,
    my_bid_amount: s.mine,
    current_price: s.current,
    bid_increment: s.inc,
    start_price: s.start,
    status: s.status,
    end_time: new Date(now + s.endIn).toISOString(),
    hammer_price: s.hammer ?? null,
    deposit: { required_amount: Math.round(s.start * 0.05), status: s.deposit },
    auto_bid: s.autoMax ? { is_active: true, max_bid_amount: s.autoMax } : null,
  }))
}

export async function myBids(params: MyBidsParams = {}): Promise<MyBidsResponse> {
  await mockDelay()
  const { status, keyword, page = 1, size = 10 } = params
  const kw = keyword?.trim().toLowerCase()
  const filtered = mockBids().filter(
    (b) => (!status || b.status === status) && (!kw || b.product_name.toLowerCase().includes(kw)),
  )
  const total_pages = Math.max(1, Math.ceil(filtered.length / size))
  const start = (page - 1) * size
  return {
    data: filtered.slice(start, start + size),
    pagination: { page, size, total_items: filtered.length, total_pages },
  }
}

export async function mySummary(): Promise<BidSummary> {
  await mockDelay()
  const all = mockBids()
  const count = (s: BidStatus) => all.filter((b) => b.status === s).length
  const leading = count('LEADING')
  const outbid = count('OUTBID')
  return {
    all: all.length,
    active: leading + outbid,
    leading,
    outbid,
    won_awaiting_payment: all.filter((b) => b.status === 'WON' && AWAITING_PAYMENT.has(b.auction_id)).length,
    won: count('WON'),
    lost: count('LOST'),
    cancelled: count('CANCELLED'),
  }
}

// ── Đặt giá (modal Confirm Your Bid) — dùng chung lot trong bộ nhớ với liveAuctionMock ──

/** Bid rơi vào cửa sổ cuối này thì tự gia hạn (anti-sniping) */
const SNIPING_WINDOW_MS = 5 * 60_000
const EXTEND_MS = 5 * 60_000
/** Các auction mà user mock đang dẫn đầu */
const LEADING = new Set<string>()
const PLACED = new Map<string, PlaceBidResponse>()
let bidSeq = 200

function activeLotOrThrow(auctionId: string) {
  if (!auctionId) throw new ApiError(400, 'auction_id is required')
  const lot = findMockLot(auctionId)
  if (!lot) throw new ApiError(404, 'Auction not found')
  if (lot.status !== 'ACTIVE' || Date.parse(lot.end_time) <= Date.now())
    throw new ApiError(410, 'Auction has not started or has already ended')
  return lot
}

export async function nextMinimum(auction_id: string): Promise<NextMinimumBid> {
  await mockDelay()
  const lot = activeLotOrThrow(auction_id)
  const inc = mockBidIncrement(lot.current_price)
  const next = lot.current_price + inc
  return {
    auction_id,
    current_price: lot.current_price,
    bid_increment: inc,
    next_minimum_bid: next,
    suggested_bids: [next, next + inc, next + 2 * inc],
    auction_end_time: lot.end_time,
  }
}

export async function placeBid(payload: PlaceBidPayload, idempotencyKey: string): Promise<PlaceBidResponse> {
  await mockDelay()
  const replay = PLACED.get(idempotencyKey)
  if (replay) return replay

  const { auction_id, bid_amount, confirm_binding } = payload
  if (confirm_binding !== true) throw new ApiError(400, 'confirm_binding must be true')
  if (!Number.isFinite(bid_amount) || bid_amount <= 0) throw new ApiError(400, 'Invalid input data')
  const lot = activeLotOrThrow(auction_id)
  if (!isMockDepositRegistered(auction_id)) throw new ApiError(409, 'Deposit not registered')
  if (LEADING.has(auction_id)) throw new ApiError(409, 'You are already the highest bidder')
  const min = lot.current_price + mockBidIncrement(lot.current_price)
  if (bid_amount < min) throw new ApiError(409, 'Bid is lower than current_price + bid_increment')

  const extended = Date.parse(lot.end_time) - Date.now() <= SNIPING_WINDOW_MS
  if (extended) {
    lot.end_time = new Date(Date.parse(lot.end_time) + EXTEND_MS).toISOString()
    lot.extended_minutes += EXTEND_MS / 60_000
  }
  lot.current_price = bid_amount
  lot.bid_count += 1
  LEADING.add(auction_id)

  const res: PlaceBidResponse = {
    message: 'Bid placed',
    bid_id: `BID-${++bidSeq}`,
    auction_id,
    bid_amount,
    current_price: bid_amount,
    is_leading: true,
    next_minimum_bid: bid_amount + mockBidIncrement(bid_amount),
    auction_end_time: lot.end_time,
    extended,
  }
  PLACED.set(idempotencyKey, res)
  return res
}
