// =============================================================================
// MOCK API — Dashboard điều hành đấu giá (Staff nhóm AUCTION)
//   Tài khoản demo: auction@gmail.com / Abc@1234
//   Thời gian kết thúc phiên tính từ lúc tải trang để đồng hồ đếm ngược chạy thật.
// =============================================================================
import type { AuctionOpsDashboard, AuctionOpsRange, BidAnomaly, LiveSession, UrgentAppraisal } from '../../types/staffAuction'
import { ApiError } from '../apiError'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=400&q=80`
const loadedAt = Date.now()
const inMs = (h: number, m: number, s: number) => new Date(loadedAt + ((h * 60 + m) * 60 + s) * 1000).toISOString()
const agoMs = (minutes: number) => new Date(loadedAt - minutes * 60_000).toISOString()

const liveSessions: LiveSession[] = [
  {
    auction_id: 'lot-901',
    title: 'Tranh sơn mài Triều Nguyễn "Yến tiệc cung đình"',
    image_url: img('photo-1578301978693-85fa9c0320b9'),
    category: 'Tranh & Mỹ thuật',
    bid_count: 28,
    current_price: 1_850_000_000,
    ends_at: inMs(0, 14, 29),
    flag: 'EARLY_END',
    priority: true,
    leader_alias: 'Bidder #9821',
    bid_increment: 50_000_000,
  },
  {
    auction_id: 'lot-894',
    title: 'Patek Philippe Grand Complications 5270P',
    image_url: img('photo-1523170335258-f5ed11844a49'),
    category: 'Đồng hồ',
    bid_count: 45,
    current_price: 4_600_000_000,
    ends_at: inMs(0, 45, 10),
    flag: 'EXCLUSIVE',
    priority: true,
    leader_alias: '#004',
    leader_tier: 'VIP Platinum',
    deposit: 500_000_000,
  },
  {
    auction_id: 'lot-880',
    title: 'Bình ngọc phỉ thúy hoàng gia thời Thanh',
    image_url: img('photo-1578749556568-bc2c40e68b61'),
    category: 'Đá quý & Cổ vật',
    bid_count: 19,
    current_price: 920_000_000,
    ends_at: inMs(1, 12, 0),
    flag: null,
    priority: false,
    verified_by: "Sotheby's Singapore",
  },
  {
    auction_id: 'lot-872',
    title: 'Vòng tay Kim Cương Pink Diamond 18K',
    image_url: img('photo-1605100804763-247f67b3557e'),
    category: 'Trang sức Kim cương',
    bid_count: 52,
    current_price: 6_200_000_000,
    ends_at: inMs(2, 30, 15),
    flag: null,
    priority: false,
    bids_per_minute: 1.8,
  },
  {
    auction_id: 'lot-866',
    title: 'Túi Hermès Birkin 25 Himalaya',
    image_url: img('photo-1584917865442-de89df76afd3'),
    category: 'Túi xách',
    bid_count: 31,
    current_price: 3_150_000_000,
    ends_at: inMs(3, 5, 40),
    flag: null,
    priority: true,
    bids_per_minute: 0.9,
  },
  {
    auction_id: 'lot-861',
    title: 'Máy ảnh Leica M3 Double Stroke 1954',
    image_url: img('photo-1516035069371-29a1b244cc32'),
    category: 'Máy ảnh',
    bid_count: 12,
    current_price: 410_000_000,
    ends_at: inMs(4, 20, 0),
    flag: null,
    priority: false,
    verified_by: 'Leica Classic Hà Nội',
  },
  {
    auction_id: 'lot-858',
    title: 'Nhẫn Sapphire Kashmir 6.2ct',
    image_url: img('photo-1599643478518-a784e5dc4c8f'),
    category: 'Trang sức Kim cương',
    bid_count: 23,
    current_price: 2_700_000_000,
    ends_at: inMs(5, 10, 30),
    flag: null,
    priority: true,
    bids_per_minute: 1.2,
  },
  {
    auction_id: 'lot-850',
    title: 'Đồng hồ Rolex Submariner 5513',
    image_url: img('photo-1547996160-81dfa63595aa'),
    category: 'Đồng hồ',
    bid_count: 17,
    current_price: 780_000_000,
    ends_at: inMs(6, 0, 0),
    flag: null,
    priority: false,
    leader_alias: 'Bidder #3310',
    bid_increment: 10_000_000,
  },
]

const appraisals: UrgentAppraisal[] = [
  {
    consignment_id: 'cs-6239',
    title: 'Rolex Daytona 6239 "Paul Newman"',
    image_url: img('photo-1524592094714-0f0654e20314'),
    owner_name: 'Trần Đình Khôi',
    owner_tier: 'VIP',
    estimate_low: 2_800_000_000,
    estimate_high: 3_200_000_000,
    submitted_at: agoMs(18),
    vip: true,
  },
  {
    consignment_id: 'cs-celadon',
    title: 'Bát men ngọc thời Trần',
    image_url: img('photo-1578749556568-bc2c40e68b61'),
    owner_name: 'Bảo tàng tư nhân Hồn Việt',
    estimate_low: 850_000_000,
    estimate_high: 1_100_000_000,
    submitted_at: agoMs(42),
    vip: false,
  },
  {
    consignment_id: 'cs-macallan',
    title: 'Macallan 1926 60 năm tuổi',
    image_url: MOCK_PRODUCT_IMAGE,
    owner_name: 'Lê Vũ Hào',
    owner_tier: 'Collector',
    estimate_low: 4_500_000_000,
    estimate_high: 5_000_000_000,
    submitted_at: agoMs(75),
    vip: false,
  },
]

let anomaly: BidAnomaly | null = {
  auction_id: 'lot-915',
  title: 'Bộ trà Tử Sa thế kỷ 18',
  spike_ratio: 4.2,
  price_from: 180_000_000,
  price_to: 950_000_000,
  bidder_alias: 'User_HN_9801',
  bidder_note: 'Mới tạo 2 giờ trước, cọc mức cơ bản 50M. Nguy cơ đặt ảo.',
  status: 'OPEN',
}

/** Dùng cho mock giám sát: phiên đang chạy theo id (bản gốc để đồng bộ giá về dashboard) */
export function findMockLiveSession(auctionId: string): LiveSession | undefined {
  return liveSessions.find((s) => s.auction_id === auctionId)
}

export async function getAuctionOpsDashboard({ range }: { range: AuctionOpsRange }): Promise<AuctionOpsDashboard> {
  await mockDelay()
  const week = range === 'LAST_7_DAYS'
  return {
    generated_at: new Date().toISOString(),
    kpis: {
      live_sessions: 8,
      live_bids: week ? 1_284 : 142,
      live_opening_value: 42_500_000_000,
      live_activity: 'ACTIVE',
      pending_consignments: week ? 47 : 19,
      vip_priority: week ? 11 : 6,
      vip_tier: 'Diamond',
      upcoming_24h: 12,
      upcoming_note: 'Đã khóa danh mục & đặt cọc',
      hammer_rate: week ? 0.886 : 0.918,
      hammer_rate_delta: week ? 0.017 : 0.042,
    },
    live_total: liveSessions.length,
    live_sessions: liveSessions,
    categories: [...new Set(liveSessions.map((s) => s.category))],
    appraisal_total: 19,
    urgent_appraisals: appraisals,
    anomaly: anomaly && { ...anomaly },
    anti_snipe: { window_seconds: 30, extend_minutes: 3 },
    guard_engine: { name: 'GuardV4', healthy: true, socket_latency_ms: 0 },
  }
}

function requireAnomaly(auctionId: string): BidAnomaly {
  if (!anomaly || anomaly.auction_id !== auctionId) throw new ApiError(404, 'Không tìm thấy cảnh báo của phiên này')
  return anomaly
}

export async function pauseAuction(auctionId: string, reason: string): Promise<BidAnomaly> {
  await mockDelay()
  if (!reason.trim()) throw new ApiError(400, 'Vui lòng nhập lý do tạm dừng')
  const current = requireAnomaly(auctionId)
  anomaly = { ...current, status: 'PAUSED' }
  return { ...anomaly }
}

export async function requestBidderOtp(auctionId: string): Promise<BidAnomaly> {
  await mockDelay()
  const current = requireAnomaly(auctionId)
  if (current.status === 'PAUSED') throw new ApiError(409, 'Phiên đã tạm dừng, không cần xác thực thêm')
  anomaly = { ...current, status: 'OTP_REQUESTED' }
  return { ...anomaly }
}

export { claimConsignment, claimNextConsignment, listConsignmentQueue, releaseConsignment } from './consignmentQueueMock'
export { getConsignmentAppraisal, rejectConsignment, requestWarehouseInspection, submitPricingProposal } from './appraisalMock'
export { cancelAuction, getAuctionMonitor, resumeAuction, retractBid, suspendAuction, suspendBidder } from './monitorMock'
export { getSessionSetup, publishSession, saveSessionDraft } from './sessionSetupMock'
export { listSessions } from './sessionListMock'
