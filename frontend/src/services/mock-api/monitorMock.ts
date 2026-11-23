// =============================================================================
// MOCK API — Giám sát trực tiếp phiên đấu giá (Staff nhóm AUCTION)
//   Mỗi lần tải dữ liệu, nếu đã ~20 giây chưa có giá mới thì giả lập một lượt đặt giá
//   (kèm luật gia hạn 3 phút khi có giá ở 30 giây cuối).
// =============================================================================
import type { AuctionMonitor, MonitorBid, MonitorBidder, UpcomingLot } from '../../types/staffAuction'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'
import { findMockLiveSession } from './staffAuctionMock'

const AUTO_BID_EVERY_MS = 20_000
const ANTI_SNIPE_WINDOW_MS = 30_000
const ANTI_SNIPE_EXTEND_MS = 3 * 60_000

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=600&q=80`

const BIDDERS: MonitorBidder[] = [
  { alias: 'VIP-9912', vip: true, suspended: false },
  { alias: '8841', vip: false, suspended: false },
  { alias: '7420', vip: false, suspended: false },
  { alias: 'VIP-0417', vip: true, suspended: false },
  { alias: '6603', vip: false, suspended: false },
]
const CHANNELS = ['Đặt giá tự động', 'Ứng dụng BLUEMOON iOS', 'Trực tiếp sàn sân VIP', 'Website']

const UPCOMING: UpcomingLot[] = [
  { lot_no: 2, title: 'Patek Philippe Nautilus 5711/1A', image_url: img('photo-1547996160-81dfa63595aa'), opening_bid: 2_100_000_000 },
  { lot_no: 3, title: 'Vòng cổ Kim cương Harry Winston', image_url: img('photo-1599643478518-a784e5dc4c8f'), opening_bid: 3_500_000_000 },
]

interface MonitorState {
  data: AuctionMonitor
  lastBidAt: number
  /** Thời gian còn lại lúc tạm dừng, để cộng bù khi mở lại */
  pausedLeftMs: number | null
}

const states = new Map<string, MonitorState>()
let bidSeq = 0

function seed(auctionId: string): MonitorState {
  const live = findMockLiveSession(auctionId)
  if (!live) throw new ApiError(404, 'Không tìm thấy phiên đấu giá')
  const step = live.bid_increment ?? Math.max(10_000_000, Math.round(live.current_price / 40 / 10_000_000) * 10_000_000)
  const now = Date.now()
  // Dựng 6 lượt gần nhất kết thúc ở giá hiện tại của phiên
  const bids: MonitorBid[] = Array.from({ length: 6 }, (_, i) => ({
    bid_id: `bid-${++bidSeq}`,
    at: new Date(now - (i * 45 + 8) * 1000).toISOString(),
    bidder_alias: BIDDERS[i % 3].alias,
    channel: CHANNELS[i % CHANNELS.length],
    amount: live.current_price - i * step,
    status: i === 0 ? 'LEADING' : 'OUTBID',
  }))
  const opening = Math.round((live.current_price / 1.54) / 10_000_000) * 10_000_000
  return {
    lastBidAt: now - 8_000,
    pausedLeftMs: null,
    data: {
      auction_id: auctionId,
      session_name: 'Tuyệt tác Đồng hồ & Trang sức Hoàng gia',
      venue: 'Hội quán BLUEMOON Opera House & phát trực tuyến',
      status: 'LIVE',
      status_reason: null,
      verified_bidders: 428,
      engine_latency_ms: 14,
      ledger_signed: true,
      lot: {
        lot_no: 1,
        title: live.title,
        brand_line: live.category,
        description:
          live.auction_id === 'lot-894'
            ? 'Mặt số hoàn thiện thủ công, bộ máy lịch vạn niên kèm bấm giờ tách giây. Fullbox, giấy chứng nhận hãng.'
            : 'Hiện vật đã qua thẩm định của BLUEMOON, hồ sơ xuất xứ và tình trạng bảo quản đầy đủ.',
        image_url: live.image_url.replace('w=400', 'w=900'),
        opening_bid: opening,
        current_price: live.current_price,
        bid_increment: step,
        ends_at: live.ends_at,
        leader_deposit: 120_000_000,
        leader_display_name: 'Trần Đình Kh***',
      },
      bids,
      bidders: BIDDERS.map((b) => ({ ...b })),
      upcoming: UPCOMING,
      server_time: new Date(now).toISOString(),
    },
  }
}

function getState(auctionId: string) {
  let state = states.get(auctionId)
  if (!state) {
    state = seed(auctionId)
    states.set(auctionId, state)
  }
  return state
}

const leading = (d: AuctionMonitor) => d.bids.find((b) => b.status === 'LEADING') ?? null

/** Đồng bộ giá hiện tại & người dẫn đầu theo các bid còn hiệu lực, và đẩy giá về dashboard */
function recompute(state: MonitorState) {
  const d = state.data
  const valid = d.bids.filter((b) => b.status !== 'RETRACTED').sort((a, b) => b.amount - a.amount)
  for (const b of valid) b.status = 'OUTBID'
  const top = valid[0]
  if (top) top.status = 'LEADING'
  d.lot.current_price = top?.amount ?? d.lot.opening_bid
  d.lot.leader_display_name = top ? (top.bidder_alias === 'VIP-9912' ? 'Trần Đình Kh***' : null) : null
  d.lot.leader_deposit = top ? (top.bidder_alias.startsWith('VIP') ? 120_000_000 : 50_000_000) : null
  const live = findMockLiveSession(d.auction_id)
  if (live) {
    live.current_price = d.lot.current_price
    live.bid_count = d.bids.filter((b) => b.status !== 'RETRACTED').length + 22
    live.ends_at = d.lot.ends_at
  }
}

/** Tiến trình phiên giữa hai lần tải: kết thúc khi hết giờ, thỉnh thoảng có giá mới */
function tick(state: MonitorState) {
  const d = state.data
  const now = Date.now()
  if (d.status !== 'LIVE') return
  const endsAt = Date.parse(d.lot.ends_at)
  if (now >= endsAt) {
    d.status = 'ENDED'
    d.status_reason = 'Đã gõ búa chốt giá'
    return
  }
  if (now - state.lastBidAt < AUTO_BID_EVERY_MS) return
  const active = d.bidders.filter((b) => !b.suspended)
  const leader = leading(d)?.bidder_alias
  const bidder = active.find((b) => b.alias !== leader)
  if (!bidder) return
  d.bids.unshift({
    bid_id: `bid-${++bidSeq}`,
    at: new Date(now).toISOString(),
    bidder_alias: bidder.alias,
    channel: CHANNELS[bidSeq % CHANNELS.length],
    amount: d.lot.current_price + d.lot.bid_increment,
    status: 'LEADING',
  })
  state.lastBidAt = now
  if (endsAt - now <= ANTI_SNIPE_WINDOW_MS) d.lot.ends_at = new Date(endsAt + ANTI_SNIPE_EXTEND_MS).toISOString()
  recompute(state)
}

function snapshot(state: MonitorState): AuctionMonitor {
  const d = state.data
  return {
    ...d,
    lot: { ...d.lot },
    bids: d.bids.map((b) => ({ ...b })),
    bidders: d.bidders.map((b) => ({ ...b })),
    server_time: new Date().toISOString(),
    engine_latency_ms: 12 + Math.round(Math.random() * 6),
  }
}

export async function getAuctionMonitor(auctionId: string): Promise<AuctionMonitor> {
  await mockDelay()
  const state = getState(auctionId)
  tick(state)
  return snapshot(state)
}

