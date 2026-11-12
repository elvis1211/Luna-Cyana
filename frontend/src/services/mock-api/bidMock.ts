// MOCK API — Bid (dùng khi VITE_USE_MOCK_API=true)
import type { AutoBidDetail, AutoBidStatus } from '../../types/autoBid'
import type {
  AuctionBid,
  AuctionBidsParams,
  AuctionBidsResponse,
  BidStatus,
  BidSummary,
  BuyNowResponse,
  DepositStatus,
  MyBid,
  MyBidsParams,
  MyBidsResponse,
  NextMinimumBid,
  PlaceBidPayload,
  PlaceBidResponse,
} from '../../types/bid'
import { BUY_NOW_CONFIRM_REQUIRED } from '../../utils/bidIncrement'
import { needsHighBidConfirm, HIGH_BID_CONFIRM_STATUS } from '../../utils/highBid'
import { ApiError } from '../apiError'
import { isMockDepositRegistered, mockDepositAmount } from './depositMock'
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
/** Auto-bid của user trên một dòng My Bids (GET /auto-bids/{auction_id}) */
export function getMockSeedAutoBid(auctionId: string): AutoBidDetail | null {
  const s = state.find((x) => x.auction === auctionId)
  if (!s?.autoMax) return null
  return {
    auto_bid_id: `AB-${auctionId.slice(4)}`,
    auction_id: auctionId,
    max_bid_amount: s.autoMax,
    bid_increment: s.inc,
    status: 'ACTIVE',
    current_auto_bid_amount: s.mine,
    limit_exceeded: false,
  }
}

/** Tắt auto-bid trên một dòng My Bids — false nếu không có auto-bid đang bật */
export function deactivateMockSeedAutoBid(auctionId: string): boolean {
  const s = state.find((x) => x.auction === auctionId)
  if (!s?.autoMax) return false
  if (s.status !== 'LEADING' && s.status !== 'OUTBID') throw new ApiError(409, 'Phiên đã kết thúc')
  s.autoMax = undefined
  return true
}

export function applyMockAutoBid(auctionId: string, max: number, confirmed?: boolean): number {
  const s = state.find((x) => x.auction === auctionId)
  if (!s) throw new ApiError(404, 'Không tìm thấy phiên đấu giá')
  if (s.status !== 'LEADING' && s.status !== 'OUTBID')
    throw new ApiError(410, 'Phiên chưa mở hoặc đã kết thúc')
  if (max < s.current + s.inc) throw new ApiError(400, 'Mức tối đa thấp hơn giá tối thiểu tiếp theo')
  requireHighBidConfirm(max, s.current, confirmed)

  s.autoMax = max
  if (s.status === 'OUTBID') {
    const amount = s.current + s.inc
    s.mine = amount
    s.current = amount
    s.status = 'LEADING'
  }
  return s.inc
}

/** Cùng luật với HighBidGuard ở backend */
function requireHighBidConfirm(amount: number, currentPrice: number, confirmed?: boolean) {
  if (needsHighBidConfirm(amount, currentPrice) && confirmed !== true)
    throw new ApiError(HIGH_BID_CONFIRM_STATUS, 'Amount is more than 5 times the current price and must be confirmed')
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
    extended_bidding: true,
    hammer_price: s.hammer ?? null,
    deposit: { required_amount: Math.round(s.start * 0.05), status: s.deposit },
    auto_bid: s.autoMax ? { is_active: true, max_bid_amount: s.autoMax, bid_increment: s.inc } : null,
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

// ── Bid log + đặt giá trên lot (modal Confirm Your Bid, trang chi tiết lot) ──
// Dùng chung lot trong bộ nhớ với liveAuctionMock nên giá / số bid trên lưới Live Auctions cũng đổi theo.

type Lot = NonNullable<ReturnType<typeof findMockLot>>

/** Bí danh paddle của user mock */
export const MOCK_MY_PADDLE = 'Paddle #204'
const RIVAL_PADDLES = ['Paddle #118', 'Paddle #305', 'Paddle #077', 'Paddle #412', 'Paddle #261', 'Paddle #149']
/** Bid rơi vào cửa sổ cuối này thì tự gia hạn (anti-sniping) */
const SNIPING_WINDOW_MS = 5 * 60_000
const EXTEND_MS = 5 * 60_000
/** Mỗi phiên gia hạn tối đa chừng này lần */
const MAX_EXTENSIONS = 7
const EXTENSIONS = new Map<string, number>()
/** Bạn dẫn đầu được chừng này thì một bidder khác trả giá cao hơn — để thử trạng thái Outbid và auto-bid */
const RIVAL_DELAY_MS = 60_000
/** Mỗi lot bidder khác chỉ phản công tối đa chừng này lần, sau đó bạn giữ được vị trí dẫn đầu */
const RIVAL_MAX_ROUNDS = 3

/** auction_id -> bid log (mới nhất trước), tạo khi được hỏi lần đầu */
const HISTORY = new Map<string, AuctionBid[]>()
/** auction_id -> thời điểm bid gần nhất của bạn */
const MY_LAST_BID_AT = new Map<string, number>()
const RIVAL_ROUNDS = new Map<string, number>()
/** auction_id -> auto-bid của bạn trên lot */
const LOT_AUTO_BIDS = new Map<string, { auto_bid_id: string; max: number; status: AutoBidStatus }>()
const PLACED = new Map<string, PlaceBidResponse>()
let bidSeq = 200

const isLive = (lot: Lot) => lot.status === 'ACTIVE' && Date.parse(lot.end_time) > Date.now()

/** Sinh bid log khớp với bid_count và giá của lot: trải đều từ giá khởi điểm tới giá hiện tại */
function historyOf(lot: Lot): AuctionBid[] {
  let log = HISTORY.get(lot.auction_id)
  if (log) return log
  log = []
  const n = lot.bid_count
  const step = n > 1 ? (lot.current_price - lot.starting_price) / (n - 1) : 0
  const last = Math.min(Date.now(), Date.parse(lot.end_time))
  const lotNo = Number(lot.lot_number) || 0
  for (let i = 0; i < n; i++) {
    log.push({
      bid_id: `BID-${lot.auction_id.slice(4)}-${String(n - i).padStart(3, '0')}`,
      bidder_alias: RIVAL_PADDLES[(lotNo + i) % RIVAL_PADDLES.length],
      bid_amount: i === 0 ? lot.current_price : Math.max(lot.starting_price, Math.round((lot.current_price - i * step) / 500) * 500),
      bid_time: new Date(last - i * 6 * 60_000 - (i ? 37_000 : 90_000)).toISOString(),
      status: i === 0 ? 'LEADING' : 'OUTBID',
      is_mine: false,
      is_auto_bid: false,
    })
  }
  HISTORY.set(lot.auction_id, log)
  return log
}

const isMockLeader = (lot: Lot) => historyOf(lot)[0]?.is_mine === true

/** Ghi một bid lên lot: bid cũ -> OUTBID, cập nhật giá / số bid, gia hạn nếu rơi vào 5 phút cuối (tối đa MAX_EXTENSIONS lần) */
function recordBid(lot: Lot, amount: number, mine: boolean, auto = false) {
  const log = historyOf(lot) // tạo log trước khi đổi giá để lịch sử cũ không lệch
  for (const b of log) if (b.status === 'LEADING') b.status = 'OUTBID'
  const extensions = EXTENSIONS.get(lot.auction_id) ?? 0
  const extended = extensions < MAX_EXTENSIONS && Date.parse(lot.end_time) - Date.now() <= SNIPING_WINDOW_MS
  if (extended) {
    EXTENSIONS.set(lot.auction_id, extensions + 1)
    lot.end_time = new Date(Date.parse(lot.end_time) + EXTEND_MS).toISOString()
    lot.extended_minutes += EXTEND_MS / 60_000
  }
  lot.current_price = amount
  lot.bid_count += 1
  const lotNo = Number(lot.lot_number) || 0
  const bid: AuctionBid = {
    bid_id: `BID-${++bidSeq}`,
    bidder_alias: mine ? MOCK_MY_PADDLE : RIVAL_PADDLES[(lotNo + bidSeq) % RIVAL_PADDLES.length],
    bid_amount: amount,
    bid_time: new Date().toISOString(),
    status: 'LEADING',
    is_mine: mine,
    is_auto_bid: auto,
  }
  log.unshift(bid)
  if (mine) MY_LAST_BID_AT.set(lot.auction_id, Date.now())
  return { bid, extended }
}

/** Engine proxy bidding: bạn đang bị vượt mà còn trần thì tự nâng giá theo bước giá hiện tại */
function runLotAutoBid(lot: Lot) {
  const ab = LOT_AUTO_BIDS.get(lot.auction_id)
  if (!ab || ab.status !== 'ACTIVE' || !isLive(lot) || isMockLeader(lot)) return
  const inc = mockBidIncrement(lot)
  if (lot.current_price + inc > ab.max) {
    ab.status = 'LIMIT_EXCEEDED'
    return
  }
  recordBid(lot, lot.current_price + inc, true, true)
}

/** Giả lập bidder khác vượt giá bạn sau RIVAL_DELAY_MS (chạy mỗi lần FE hỏi dữ liệu của lot) */
function simulateRival(lot: Lot) {
  const at = MY_LAST_BID_AT.get(lot.auction_id)
  const rounds = RIVAL_ROUNDS.get(lot.auction_id) ?? 0
  if (!at || !isLive(lot) || !isMockLeader(lot) || rounds >= RIVAL_MAX_ROUNDS || Date.now() - at < RIVAL_DELAY_MS) return
  RIVAL_ROUNDS.set(lot.auction_id, rounds + 1)
  MY_LAST_BID_AT.delete(lot.auction_id)
  recordBid(lot, lot.current_price + mockBidIncrement(lot), false)
  runLotAutoBid(lot)
}

function lotOrThrow(auctionId: string) {
  if (!auctionId) throw new ApiError(400, 'Thiếu mã phiên đấu giá')
  const lot = findMockLot(auctionId)
  if (!lot) throw new ApiError(404, 'Không tìm thấy phiên đấu giá')
  simulateRival(lot)
  return lot
}

function activeLotOrThrow(auctionId: string) {
  const lot = lotOrThrow(auctionId)
  if (!isLive(lot)) throw new ApiError(410, 'Phiên chưa mở hoặc đã kết thúc')
  return lot
}

export async function history(auction_id: string, params: AuctionBidsParams = {}): Promise<AuctionBidsResponse> {
  await mockDelay()
  const { page = 1, size = 20 } = params
  if (page < 1 || size < 1) throw new ApiError(400, 'Bộ lọc không hợp lệ')
  const log = historyOf(lotOrThrow(auction_id))
  const start = (page - 1) * size
  return {
    auction_id,
    total_bids: log.length,
    data: log.slice(start, start + size).map((b) => ({ ...b })),
    pagination: { page, size, total_items: log.length, total_pages: Math.max(1, Math.ceil(log.length / size)) },
  }
}

export async function nextMinimum(auction_id: string): Promise<NextMinimumBid> {
  await mockDelay()
  const lot = activeLotOrThrow(auction_id)
  const inc = mockBidIncrement(lot)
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

  const { auction_id, bid_amount, confirm_binding, confirm_high_amount } = payload
  if (confirm_binding !== true) throw new ApiError(400, 'Cần xác nhận giá đặt có giá trị ràng buộc')
  if (!Number.isFinite(bid_amount) || bid_amount <= 0) throw new ApiError(400, 'Dữ liệu không hợp lệ')
  const lot = activeLotOrThrow(auction_id)
  if (!isMockDepositRegistered(auction_id)) throw new ApiError(409, 'Bạn chưa đặt cọc cho phiên này')
  if (isMockLeader(lot)) throw new ApiError(409, 'Bạn đang trả giá cao nhất rồi')
  const min = lot.current_price + mockBidIncrement(lot)
  if (bid_amount < min) throw new ApiError(409, 'Giá đặt thấp hơn giá hiện tại cộng bước giá')
  // BR-BID-03: bid từ giá Mua ngay trở lên không ghi thành bid thường
  if (lot.buy_now_price && bid_amount >= lot.buy_now_price) {
    throw new ApiError(409, 'Giá bạn nhập đạt giá Mua ngay. Hãy xác nhận Mua ngay.', BUY_NOW_CONFIRM_REQUIRED)
  }
  requireHighBidConfirm(bid_amount, lot.current_price, confirm_high_amount)

  const { bid, extended } = recordBid(lot, bid_amount, true)
  const res: PlaceBidResponse = {
    message: 'Bid placed',
    bid_id: bid.bid_id,
    auction_id,
    bid_amount,
    current_price: bid_amount,
    is_leading: true,
    next_minimum_bid: bid_amount + mockBidIncrement(lot),
    auction_end_time: lot.end_time,
    extended,
  }
  PLACED.set(idempotencyKey, res)
  return res
}

const BOUGHT = new Map<string, BuyNowResponse>()
const WINNER_PAY_MS = 24 * H

/** POST /auctions/{auction_id}/buy-now — đóng phiên ngay tại giá Mua ngay, cấn trừ cọc, hạn trả phần còn lại 24 giờ */
export async function buyNow(auctionId: string, idempotencyKey: string): Promise<BuyNowResponse> {
  await mockDelay()
  const replay = BOUGHT.get(idempotencyKey)
  if (replay) return replay
  const lot = activeLotOrThrow(auctionId)
  const price = lot.buy_now_price
  if (!price) throw new ApiError(409, 'Phiên này không có giá Mua ngay.')
  if (lot.current_price >= price) throw new ApiError(409, 'Giá hiện tại đã đạt giá Mua ngay.')
  if (!isMockDepositRegistered(auctionId)) throw new ApiError(409, 'Bạn cần đặt cọc trước khi Mua ngay.')

  recordBid(lot, price, true)
  // Phiên đóng ngay: không gia hạn, không cho đặt giá tiếp
  lot.status = 'ENDED'
  lot.end_time = new Date().toISOString()
  lot.hammer_price = price
  MY_LAST_BID_AT.delete(auctionId)
  const ab = LOT_AUTO_BIDS.get(auctionId)
  if (ab && ab.status === 'ACTIVE') ab.status = 'ENDED'

  const deposit = mockDepositAmount(auctionId)
  const res: BuyNowResponse = {
    message: 'Bought now',
    auction_id: auctionId,
    price,
    deposit_applied: deposit,
    remaining_amount: Math.max(0, price - deposit),
    payment_due_at: new Date(Date.now() + WINNER_PAY_MS).toISOString(),
  }
  BOUGHT.set(idempotencyKey, res)
  return res
}

/** Phiên mà người dùng mock đã thắng (lot đã đóng và mình dẫn đầu, hoặc dòng My Bids WON) — dùng cho winnerPaymentMock */
export function getMockWin(auctionId: string): { product_name: string; image_url: string | null; winning_price: number; deposit: number; ended_at: string } | null {
  const lot = findMockLot(auctionId)
  if (lot) {
    if (isLive(lot) || !isMockLeader(lot)) return null
    return {
      product_name: lot.product_name,
      image_url: lot.image_url,
      winning_price: lot.hammer_price ?? lot.current_price,
      deposit: mockDepositAmount(auctionId),
      ended_at: lot.end_time,
    }
  }
  const seed = state.find((x) => x.auction === auctionId && x.status === 'WON')
  if (!seed) return null
  return {
    product_name: seed.name,
    image_url: MOCK_PRODUCT_IMAGE,
    winning_price: seed.hammer ?? seed.mine,
    deposit: Math.round(seed.start * 0.1),
    // Cho dòng mẫu vừa kết thúc để còn trong hạn 24 giờ
    ended_at: new Date(Date.now() - 2 * H).toISOString(),
  }
}

// ── Auto-bid trên lot (autoBidMock gọi vào đây) ──

/** GET /auto-bids/{auction_id} cho lot — null nếu chưa bật, undefined nếu không phải lot */
export function getMockLotAutoBid(auctionId: string): AutoBidDetail | null | undefined {
  const lot = findMockLot(auctionId)
  if (!lot) return undefined
  simulateRival(lot)
  const ab = LOT_AUTO_BIDS.get(auctionId)
  if (!ab) return null
  if (ab.status === 'ACTIVE' && !isLive(lot)) ab.status = 'ENDED'
  return {
    auto_bid_id: ab.auto_bid_id,
    auction_id: auctionId,
    max_bid_amount: ab.max,
    bid_increment: mockBidIncrement(lot),
    status: ab.status,
    current_auto_bid_amount: historyOf(lot).find((b) => b.is_mine)?.bid_amount ?? 0,
    limit_exceeded: ab.status === 'LIMIT_EXCEEDED',
  }
}

/** PUT /auto-bids/{auction_id} cho lot — cùng luật validate với backend; undefined nếu không phải lot */
export function upsertMockLotAutoBid(
  auctionId: string,
  max: number,
  confirmed?: boolean,
): { created: boolean; auto_bid_id: string; bid_increment: number } | undefined {
  const lot = findMockLot(auctionId)
  if (!lot) return undefined
  if (!isLive(lot)) throw new ApiError(410, 'Phiên đã kết thúc')
  if (!isMockDepositRegistered(auctionId)) throw new ApiError(409, 'Bạn chưa đặt cọc cho phiên này')
  const lotInc = mockBidIncrement(lot)
  if (max < lot.current_price + lotInc) throw new ApiError(400, 'Mức tối đa thấp hơn giá tối thiểu tiếp theo')
  requireHighBidConfirm(max, lot.current_price, confirmed)

  const existing = LOT_AUTO_BIDS.get(auctionId)
  const auto_bid_id = existing?.auto_bid_id ?? `AB-${auctionId.slice(4)}`
  LOT_AUTO_BIDS.set(auctionId, { auto_bid_id, max, status: 'ACTIVE' })
  runLotAutoBid(lot) // đang không dẫn đầu -> đặt ngay một bid thay bạn
  return { created: !existing, auto_bid_id, bid_increment: mockBidIncrement(lot) }
}

/** DELETE /auto-bids/{auction_id} cho lot — false nếu chưa bật, undefined nếu không phải lot */
export function deactivateMockLotAutoBid(auctionId: string): boolean | undefined {
  const lot = findMockLot(auctionId)
  if (!lot) return undefined
  const ab = LOT_AUTO_BIDS.get(auctionId)
  if (!ab || ab.status === 'DEACTIVATED') return false
  if (!isLive(lot)) throw new ApiError(409, 'Phiên đã kết thúc')
  ab.status = 'DEACTIVATED'
  return true
}
