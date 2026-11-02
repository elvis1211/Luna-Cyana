// MOCK API — Staff kiểm duyệt đấu giá (dùng khi VITE_USE_MOCK_API=true)
import type {
  AuctionReview,
  AuctionReviewListParams,
  AuctionReviewListResponse,
  AuctionReviewSummary,
} from '../../types/staffAuction'
import { ApiError } from '../apiError'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

const D = 24 * 3_600_000
const iso = (offset: number) => new Date(Date.now() + offset).toISOString()

function seed(auction_id: string, title: string, category: string, starting_price: number, startIn: number): AuctionReview {
  return {
    auction_id,
    title,
    product_name: title,
    category,
    brand: null,
    seller_name: 'seller',
    description: 'Submitted by the seller for review.',
    image_urls: [MOCK_PRODUCT_IMAGE],
    starting_price,
    buy_now_price: null,
    reserve_price: null,
    start_time: iso(startIn),
    end_time: iso(startIn + 2 * D),
    created_at: iso(-D),
    status: 'PENDING_REVIEW',
    reject_reason: null,
    reviewed_at: null,
  }
}

let auctions: AuctionReview[] = [
  seed('AUC-2001', 'Rolex Submariner Date 126610LN', 'Timepieces', 250_000_000, 3 * D),
  seed('AUC-2002', 'Imperial Cobalt Blue Lotus Vase', 'Porcelain', 120_000_000, 5 * D),
  // Giờ bắt đầu đã qua: duyệt bị chặn, chỉ có thể từ chối
  seed('AUC-2003', 'Vintage Leica M3 Rangefinder', 'Cameras', 45_000_000, -2 * 3_600_000),
]
let approvedToday = 0
let rejectedToday = 0

function find(auctionId: string): AuctionReview {
  // Backend nhận cả "10" lẫn "AUC-10"
  const key = auctionId.replace(/^AUC-?/i, '')
  const found = auctions.find((a) => a.auction_id.replace(/^AUC-?/i, '') === key)
  if (!found) throw new ApiError(404, 'Auction not found')
  return found
}

function review(auctionId: string, changes: Partial<AuctionReview>): AuctionReview {
  const current = find(auctionId)
  const updated = { ...current, ...changes, reviewed_at: new Date().toISOString() }
  auctions = auctions.map((a) => (a.auction_id === current.auction_id ? updated : a))
  return updated
}

/** Chỉ quyết định được phiên đang chờ duyệt — lần quyết định thứ hai trả 409 như backend. */
function requirePending(auctionId: string): AuctionReview {
  const current = find(auctionId)
  if (current.status !== 'PENDING_REVIEW') {
    throw new ApiError(409, `Auction is not waiting for review (current status: ${current.status})`)
  }
  return current
}

export async function listAuctions(params: AuctionReviewListParams = {}): Promise<AuctionReviewListResponse> {
  await mockDelay()
  const { status = 'PENDING_REVIEW', page = 1, size = 10 } = params
  const filtered = auctions.filter((a) => a.status === status)
  return {
    data: filtered.slice((page - 1) * size, page * size),
    pagination: { page, size, total_items: filtered.length, total_pages: Math.max(1, Math.ceil(filtered.length / size)) },
  }
}

export async function getSummary(): Promise<AuctionReviewSummary> {
  await mockDelay()
  return {
    pending_review: auctions.filter((a) => a.status === 'PENDING_REVIEW').length,
    approved_today: approvedToday,
    rejected_today: rejectedToday,
  }
}

export async function getAuction(auctionId: string): Promise<AuctionReview> {
  await mockDelay()
  return find(auctionId)
}

export async function approveAuction(auctionId: string): Promise<AuctionReview> {
  await mockDelay()
  const current = requirePending(auctionId)
  if (Date.parse(current.start_time) <= Date.now()) {
    throw new ApiError(409, 'Auction start time has already passed; reject it so the seller can reschedule')
  }
  approvedToday += 1
  return review(auctionId, { status: 'SCHEDULED' })
}

export async function rejectAuction(auctionId: string, reason: string): Promise<AuctionReview> {
  await mockDelay()
  requirePending(auctionId)
  rejectedToday += 1
  return review(auctionId, { status: 'REJECTED', reject_reason: reason })
}
