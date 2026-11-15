// MOCK API — Seller Auctions (dùng khi VITE_USE_MOCK_API=true)
import type {
  SellerAuction,
  SellerAuctionBidRecord,
  SellerAuctionFormat,
  SellerAuctionListParams,
  SellerAuctionListResponse,
  SellerAuctionStatus,
  SellerAuctionSummary,
  SellerAuctionUpsertPayload,
  SettlementStatus,
} from '../../types/sellerAuction'
import { bidIncrementFor } from '../../utils/bidIncrement'
import { MOCK_PRODUCT_IMAGE, MOCK_WATCH_GALLERY_IMAGES } from './mockAssets'
import { mockDelay } from './mockUtils'
import { getProduct } from './productMock'

const H = 3_600_000
const D = 24 * H
let auctionOverrides: SellerAuction[] = []

interface Seed {
  id: string
  product: string
  title: string
  category: string
  brand?: string
  location: string
  lots: number
  format: SellerAuctionFormat
  status: SellerAuctionStatus
  /** start_time = now + startIn (âm = đã bắt đầu) */
  startIn: number
  /** end_time = now + endIn (âm = đã kết thúc) */
  endIn: number
  /** created_at = now - createdAgo */
  createdAgo: number
  bid?: number
  bids?: number
  bidders?: number
  est: [number, number]
  startingPrice?: number
  preReg?: number
  hammer?: number
  settlement?: SettlementStatus
}

const hms = (h: number, m: number, s: number) => h * H + m * 60_000 + s * 1000

function mockBidHistory(seed: Seed, now: number): SellerAuctionBidRecord[] {
  const totalBids = seed.bids ?? 0
  const highestBid = seed.bid ?? seed.hammer
  if (!totalBids || highestBid == null) return []

  const startingPrice = seed.startingPrice ?? seed.est[0]
  const recordCount = Math.min(totalBids, 8)
  const step = recordCount > 1
    ? Math.max(1, Math.floor((highestBid - startingPrice) / (recordCount - 1)))
    : 0
  const timestampBase = seed.status === 'ACTIVE' ? now : now + seed.endIn
  const bidders = ['007', '003', '005', '002', '011', '004', '008', '006']

  return Array.from({ length: recordCount }, (_, index) => ({
    sequence: totalBids - index,
    bidder_label: `Anonymous Bidder #${bidders[index % bidders.length]}`,
    amount: Math.max(startingPrice, highestBid - step * index),
    timestamp: new Date(timestampBase - index * 6 * 60_000).toISOString(),
    audit_status: index === 0
      ? seed.status === 'ACTIVE' ? 'Active high bid' : 'Winning bid'
      : 'Verified · outbid',
  }))
}

// 18 dòng = Live 3 · Upcoming 5 · Ended 7 · Draft 3 (khớp thiết kế).
const SEEDS: Seed[] = [
  // ── LIVE ──
  { id: 'AUC-1042', product: 'PRD-1042', title: 'Important Geneva Timepieces & Grand Complications', category: 'Timepieces', brand: 'Patek Philippe', location: 'Geneva, Switzerland', lots: 84, format: 'LIVE_STREAMING', status: 'ACTIVE', startIn: -10 * H, endIn: hms(2, 14, 33), createdAgo: 40 * D, bid: 2_560_000, bids: 47, bidders: 31, est: [2_000_000, 3_000_000], startingPrice: 2_000_000 },
  { id: 'AUC-1038', product: 'PRD-1038', title: 'The Maranello Legacy: Vintage Motorcars 1955–1975', category: 'Motorcars', brand: 'Ferrari', location: 'Monaco', lots: 22, format: 'LIVE_STREAMING', status: 'ACTIVE', startIn: -6 * H, endIn: hms(5, 42, 10), createdAgo: 35 * D, bid: 1_845_000, bids: 32, bidders: 24, est: [1_500_000, 2_400_000] },
  { id: 'AUC-1031', product: 'PRD-1031', title: 'Rare Diamonds & Exceptional Gemstones', category: 'Gemstones', brand: 'Gübelin', location: 'Antwerp', lots: 56, format: 'TIMED', status: 'ACTIVE', startIn: -5 * H, endIn: hms(8, 3, 47), createdAgo: 36 * D, bid: 940_000, bids: 28, bidders: 19, est: [800_000, 1_300_000] },

  // ── UPCOMING ──
  { id: 'AUC-1046', product: 'PRD-1046', title: 'Imperial Chinese Porcelain & Jade Carvings', category: 'Porcelain', location: 'Hong Kong', lots: 120, format: 'LIVE_STREAMING', status: 'SCHEDULED', startIn: 2 * D, endIn: 3 * D, createdAgo: 18 * D, est: [3_200_000, 4_800_000], preReg: 146 },
  { id: 'AUC-1050', product: 'PRD-1050', title: 'Contemporary Masters: Post-War & Modern Art', category: 'Modern Art', location: 'New York', lots: 68, format: 'EVENING_SALE', status: 'SCHEDULED', startIn: 9 * D, endIn: 10 * D, createdAgo: 6 * D, est: [8_500_000, 12_000_000], preReg: 89 },
  { id: 'AUC-1053', product: 'PRD-1053', title: 'Fine Wine & Rare Spirits from Private Cellars', category: 'Wine', location: 'London', lots: 210, format: 'TIMED', status: 'SCHEDULED', startIn: 12 * D, endIn: 16 * D, createdAgo: 44 * D, est: [600_000, 900_000], preReg: 52 },
  { id: 'AUC-1055', product: 'PRD-1055', title: 'Jewels of the Belle Époque', category: 'Jewellery', location: 'Paris', lots: 74, format: 'LIVE_STREAMING', status: 'SCHEDULED', startIn: 17 * D, endIn: 18 * D, createdAgo: 52 * D, est: [1_800_000, 2_600_000], preReg: 67 },
  { id: 'AUC-1058', product: 'PRD-1058', title: 'Rare Books, Manuscripts & Maps', category: 'Books', location: 'London', lots: 96, format: 'TIMED', status: 'SCHEDULED', startIn: 24 * D, endIn: 29 * D, createdAgo: 61 * D, est: [450_000, 700_000], preReg: 31 },

  // ── ENDED ──
  { id: 'AUC-1021', product: 'PRD-1021', title: 'The Venetian Sale: Old Master Paintings', category: 'Old Masters', location: 'London', lots: 39, format: 'LIVE_STREAMING', status: 'ENDED', startIn: -20 * D, endIn: -18 * D, createdAgo: 70 * D, bids: 61, bidders: 38, est: [3_500_000, 4_500_000], hammer: 4_120_000, settlement: 'COMPLETED' },
  { id: 'AUC-1017', product: 'PRD-1017', title: 'Haute Horlogerie: Independent Makers', category: 'Timepieces', location: 'Geneva, Switzerland', lots: 58, format: 'LIVE_STREAMING', status: 'ENDED', startIn: -27 * D, endIn: -25 * D, createdAgo: 80 * D, bids: 74, bidders: 45, est: [2_200_000, 3_000_000], hammer: 3_480_000, settlement: 'COMPLETED' },
  { id: 'AUC-1012', product: 'PRD-1012', title: 'Scuderia Archive: Racing Memorabilia', category: 'Motorcars', location: 'Monaco', lots: 31, format: 'TIMED', status: 'ENDED', startIn: -33 * D, endIn: -30 * D, createdAgo: 90 * D, bids: 40, bidders: 27, est: [900_000, 1_400_000], hammer: 1_260_000, settlement: 'AWAITING_PAYMENT' },
  { id: 'AUC-1009', product: 'PRD-1009', title: 'Colour Diamonds: The Pink & Blue Collection', category: 'Gemstones', location: 'Antwerp', lots: 18, format: 'EVENING_SALE', status: 'ENDED', startIn: -41 * D, endIn: -40 * D, createdAgo: 100 * D, bids: 52, bidders: 33, est: [5_000_000, 7_000_000], hammer: 6_340_000, settlement: 'COMPLETED' },
  { id: 'AUC-1004', product: 'PRD-1004', title: 'Ming Dynasty Blue & White', category: 'Porcelain', location: 'Hong Kong', lots: 64, format: 'LIVE_STREAMING', status: 'ENDED', startIn: -49 * D, endIn: -47 * D, createdAgo: 110 * D, bids: 33, bidders: 21, est: [1_000_000, 1_600_000], hammer: 1_390_000, settlement: 'COMPLETED' },
  { id: 'AUC-0998', product: 'PRD-0998', title: 'Post-War Prints & Multiples', category: 'Modern Art', location: 'New York', lots: 120, format: 'TIMED', status: 'ENDED', startIn: -58 * D, endIn: -54 * D, createdAgo: 120 * D, bids: 88, bidders: 56, est: [400_000, 650_000], hammer: 712_000, settlement: 'COMPLETED' },
  { id: 'AUC-0991', product: 'PRD-0991', title: 'Vintage Champagne & Burgundy', category: 'Wine', location: 'London', lots: 142, format: 'TIMED', status: 'ENDED', startIn: -66 * D, endIn: -62 * D, createdAgo: 130 * D, bids: 47, bidders: 29, est: [300_000, 480_000], hammer: 436_000, settlement: 'COMPLETED' },

  // ── DRAFT ──
  { id: 'AUC-1061', product: 'PRD-1061', title: 'Art Déco Jewellery & Objets de Vertu', category: 'Jewellery', location: 'Paris', lots: 45, format: 'LIVE_STREAMING', status: 'DRAFT', startIn: 30 * D, endIn: 31 * D, createdAgo: 2 * D, est: [700_000, 1_100_000] },
  { id: 'AUC-1060', product: 'PRD-1060', title: 'Pre-War Grand Touring Automobiles', category: 'Motorcars', location: 'Monaco', lots: 14, format: 'EVENING_SALE', status: 'DRAFT', startIn: 45 * D, endIn: 46 * D, createdAgo: 33 * D, est: [4_000_000, 6_500_000] },
  { id: 'AUC-1057', product: 'PRD-1057', title: 'Contemporary Asian Art', category: 'Modern Art', location: 'Hong Kong', lots: 52, format: 'TIMED', status: 'DRAFT', startIn: 60 * D, endIn: 64 * D, createdAgo: 39 * D, est: [2_500_000, 3_800_000] },
]

function mockAuctions(): SellerAuction[] {
  const now = Date.now()
  const iso = (t: number) => new Date(t).toISOString()
  const seeded = SEEDS.map((s) => ({
    auction_id: s.id,
    product_id: s.product,
    product_name: s.title,
    category: s.category,
    brand: s.brand ?? null,
    location: s.location,
    lot_count: s.lots,
    format: s.format,
    image_url: MOCK_PRODUCT_IMAGE,
    image_urls: MOCK_WATCH_GALLERY_IMAGES,
    status: s.status,
    start_time: iso(now + s.startIn),
    end_time: iso(now + s.endIn),
    created_at: iso(now - s.createdAgo),
    current_bid: s.bid ?? null,
    bid_count: s.bids ?? 0,
    bidder_count: s.bidders ?? 0,
    estimate_low: s.est[0],
    estimate_high: s.est[1],
    starting_price: s.startingPrice ?? s.est[0],
    bid_increment: bidIncrementFor(s.startingPrice ?? s.est[0]),
    extended_bidding: true,
    bid_history: mockBidHistory(s, now),
    pre_registered: s.preReg ?? 0,
    hammer_price: s.hammer ?? null,
    settlement_status: s.settlement ?? null,
  }))
  return [
    ...seeded.map((auction) => auctionOverrides.find((override) => override.auction_id === auction.auction_id) ?? auction),
    ...auctionOverrides.filter((override) => !seeded.some((auction) => auction.auction_id === override.auction_id)),
  ]
}

/** Giống backend: tên và giá khởi điểm lấy từ sản phẩm trong inventory. */
async function productFacts(productId: string) {
  const product = await getProduct(productId)
  return { name: product.productName, price: product.price }
}

function buildAuction(
  payload: SellerAuctionUpsertPayload,
  auctionId: string,
  status: 'DRAFT' | 'SCHEDULED',
  product: { name: string; price: number },
): SellerAuction {
  const now = new Date().toISOString()
  return {
    auction_id: auctionId,
    product_id: payload.product_id,
    items: payload.items,
    product_name: product.name,
    category: payload.category,
    brand: payload.brand ?? null,
    location: payload.location,
    lot_count: payload.lot_count,
    format: payload.format,
    image_url: payload.image_url ?? MOCK_PRODUCT_IMAGE,
    image_urls: payload.image_urls && payload.image_urls.length > 0 ? payload.image_urls : (payload.image_url ? [payload.image_url] : [MOCK_PRODUCT_IMAGE]),
    status: status === 'SCHEDULED' ? 'PENDING_REVIEW' : status,
    start_time: payload.start_time,
    end_time: payload.end_time,
    created_at: now,
    current_bid: null,
    bid_count: 0,
    bidder_count: 0,
    estimate_low: product.price,
    estimate_high: payload.reserve_price ?? product.price,
    starting_price: product.price,
    bid_increment: bidIncrementFor(product.price),
    buy_now_price: payload.buy_now_price ?? null,
    extended_bidding: payload.extended_bidding,
    reserve_price: payload.reserve_price ?? null,
    description: payload.description ?? '',
    bid_history: [],
    pre_registered: 0,
    hammer_price: null,
    settlement_status: null,
  }
}

export async function createAuction(payload: SellerAuctionUpsertPayload, status: 'DRAFT' | 'SCHEDULED'): Promise<SellerAuction> {
  await mockDelay()
  const auction = buildAuction(payload, `AUC-${Date.now().toString().slice(-6)}`, status, await productFacts(payload.product_id))
  auctionOverrides = [...auctionOverrides, auction]
  return auction
}

export async function updateAuction(auctionId: string, payload: SellerAuctionUpsertPayload, status: 'DRAFT' | 'SCHEDULED'): Promise<SellerAuction> {
  await mockDelay()
  const current = mockAuctions().find((auction) => auction.auction_id === auctionId)
  if (!current) throw new Error('Không tìm thấy phiên đấu giá')
  const updated = { ...current, ...buildAuction(payload, auctionId, status, await productFacts(payload.product_id)), created_at: current.created_at }
  auctionOverrides = [...auctionOverrides.filter((auction) => auction.auction_id !== auctionId), updated]
  return updated
}

const time = (iso: string) => new Date(iso).getTime()
const statusOrder: Record<SellerAuctionStatus, number> = { ACTIVE: 0, SCHEDULED: 1, PENDING_REVIEW: 2, REJECTED: 3, DRAFT: 4, ENDED: 5, CANCELLED: 6 }

export async function myAuctions(params: SellerAuctionListParams = {}): Promise<SellerAuctionListResponse> {
  await mockDelay()
  const { tab = 'ALL', sort = 'UPCOMING_TIME', page = 1, size = 6, search = '' } = params

  const filtered = mockAuctions().filter((a) => {
    const matchesSearch = `${a.product_name} ${a.product_id ?? ''} ${a.auction_id} ${a.category} ${a.brand ?? ''} ${a.location}`.toLowerCase().includes(search.trim().toLowerCase())
    if (!matchesSearch) return false
    switch (tab) {
      case 'LIVE': return a.status === 'ACTIVE'
      case 'UPCOMING': return a.status === 'SCHEDULED'
      case 'PENDING_REVIEW': return a.status === 'PENDING_REVIEW'
      case 'REJECTED': return a.status === 'REJECTED'
      case 'DRAFT': return a.status === 'DRAFT'
      case 'ENDED': return a.status === 'ENDED'
      case 'CANCELLED': return a.status === 'CANCELLED'
      default: return true
    }
  })

  filtered.sort((a, b) => {
    switch (sort) {
      case 'ADDED_TIME': return time(b.created_at) - time(a.created_at)
      default: {
        const statusDifference = statusOrder[a.status] - statusOrder[b.status]
        if (statusDifference) return statusDifference
        return a.status === 'ACTIVE'
          ? time(a.end_time) - time(b.end_time)
          : a.status === 'ENDED' || a.status === 'CANCELLED'
            ? time(b.end_time) - time(a.end_time)
            : time(a.start_time) - time(b.start_time)
      }
    }
  })

  const total_pages = Math.max(1, Math.ceil(filtered.length / size))
  const start = (page - 1) * size
  return {
    data: filtered.slice(start, start + size),
    pagination: { page, size, total_items: filtered.length, total_pages },
  }
}

export async function mySummary(): Promise<SellerAuctionSummary> {
  await mockDelay()
  const all = mockAuctions()
  const live = all.filter((a) => a.status === 'ACTIVE')
  const upcoming = all.filter((a) => a.status === 'SCHEDULED')
  const monthAgo = Date.now() - 30 * D
  const nextOpen = upcoming.map((a) => a.start_time).sort()[0] ?? null
  return {
    total: all.length,
    live: live.length,
    upcoming: upcoming.length,
    ended: all.filter((a) => a.status === 'ENDED').length,
    cancelled: all.filter((a) => a.status === 'CANCELLED').length,
    draft: all.filter((a) => a.status === 'DRAFT').length,
    pending_review: all.filter((a) => a.status === 'PENDING_REVIEW').length,
    rejected: all.filter((a) => a.status === 'REJECTED').length,
    new_this_month: all.filter((a) => time(a.created_at) >= monthAgo).length,
    highest_live_bid: live.length ? Math.max(...live.map((a) => a.current_bid ?? 0)) : null,
    next_open_time: nextOpen,
  }
}

export async function getAuctionDetail(auctionId: string): Promise<SellerAuction> {
  await mockDelay()
  const found = mockAuctions().find((a) => a.auction_id === auctionId)
  if (!found) throw new Error('Không tìm thấy phiên đấu giá')
  return found
}


export async function cancelAuction(auctionId: string, reason: string): Promise<SellerAuction> {
  await mockDelay()
  const current = mockAuctions().find((a) => a.auction_id === auctionId)
  if (!current) throw new Error('Không tìm thấy phiên đấu giá')
  if (!reason.trim()) throw new Error('Vui lòng nhập lý do huỷ phiên')
  const cancellable = current.status === 'DRAFT' || current.status === 'SCHEDULED' || current.bid_count === 0
  if (!cancellable || current.status === 'ENDED' || current.status === 'CANCELLED') throw new Error('Phiên đã có lượt đặt giá hợp lệ nên không thể huỷ')
  const updated: SellerAuction = { ...current, status: 'CANCELLED' }
  auctionOverrides = [...auctionOverrides.filter((a) => a.auction_id !== auctionId), updated]
  return updated
}
