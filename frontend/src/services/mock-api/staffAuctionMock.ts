// MOCK API — Staff kiểm duyệt đấu giá (dùng khi VITE_USE_MOCK_API=true)
import type {
  AuctionReview,
  AuctionReviewDetail,
  AuctionReviewListParams,
  AuctionReviewListResponse,
  AuctionReviewSummary,
} from '../../types/staffAuction'
import { ApiError } from '../apiError'
import { MOCK_CATEGORIES } from './categoryMock'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

const D = 24 * 3_600_000
const iso = (offset: number) => new Date(Date.now() + offset).toISOString()

function seed(
  auction_id: string,
  title: string,
  category: string,
  starting_price: number,
  startIn: number,
  submittedAgo: number,
  seller: AuctionReviewDetail['seller'],
  reserve_price: number | null = null,
): AuctionReviewDetail {
  return {
    auction_id,
    product_name: title,
    category,
    brand: null,
    seller_name: seller?.name ?? null,
    description: 'Submitted by the seller for review.',
    image_urls: [MOCK_PRODUCT_IMAGE],
    starting_price,
    buy_now_price: null,
    reserve_price,
    bid_increment: Math.round(starting_price / 50),
    required_deposit: Math.round(starting_price * 0.1),
    seller,
    start_time: iso(startIn),
    end_time: iso(startIn + 2 * D),
    created_at: iso(-submittedAgo - 2 * 3_600_000),
    submitted_at: iso(-submittedAgo),
    status: 'PENDING_REVIEW',
    reject_reason: null,
    reviewed_at: null,
  }
}

let auctions: AuctionReviewDetail[] = [
  seed('AUC-2001', 'Rolex Submariner Date 126610LN', 'Haute Horologerie', 250_000_000, 3 * D, 1 * D, { seller_id: 'USR-0005', name: 'An', rating_score: 4.5, rating_count: 12, total_auctions: 8, cancelled_auctions: 2 }, 300_000_000),
  seed('AUC-2002', 'Imperial Cobalt Blue Lotus Vase', 'Fine Art & Sculpture', 120_000_000, 5 * D, 3 * D, { seller_id: 'USR-0006', name: 'Binh', rating_score: null, rating_count: 0, total_auctions: 1, cancelled_auctions: 0 }),
  // Giờ bắt đầu đã qua: duyệt bị chặn, chỉ có thể từ chối
  seed('AUC-2003', 'Vintage Leica M3 Rangefinder', 'Rare Automobilia', 45_000_000, -2 * 3_600_000, 2 * D, null),
]
let approvedToday = 0
let rejectedToday = 0

function find(auctionId: string): AuctionReviewDetail {
  // Backend nhận cả "10" lẫn "AUC-10"
  const key = auctionId.replace(/^AUC-?/i, '')
  const found = auctions.find((a) => a.auction_id.replace(/^AUC-?/i, '') === key)
  if (!found) throw new ApiError(404, 'Auction not found')
  return found
}

function review(auctionId: string, changes: Partial<AuctionReviewDetail>): AuctionReviewDetail {
  const current = find(auctionId)
  const updated = { ...current, ...changes, reviewed_at: new Date().toISOString() }
  auctions = auctions.map((a) => (a.auction_id === current.auction_id ? updated : a))
  return updated
}

/** Chỉ quyết định được phiên đang chờ duyệt — lần quyết định thứ hai trả 409 như backend. */
function requirePending(auctionId: string): AuctionReviewDetail {
  const current = find(auctionId)
  if (current.status !== 'PENDING_REVIEW') {
    throw new ApiError(409, `Auction is not waiting for review (current status: ${current.status})`)
  }
  return current
}

const VN_OFFSET = 7 * 3_600_000

/** Ngày yyyy-MM-dd theo giờ Việt Nam -> mốc 00:00 (UTC ms) của ngày đó; ném 400 như backend khi sai định dạng. */
function vnDayStart(value: string | undefined, name: string): number | null {
  const text = value?.trim()
  if (!text) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const ms = match ? Date.UTC(+match[1], +match[2] - 1, +match[3]) : NaN
  if (!match || new Date(ms).toISOString().slice(0, 10) !== text) {
    throw new ApiError(400, `Invalid ${name} (expected yyyy-MM-dd)`)
  }
  return ms - VN_OFFSET
}

/** Lọc và sắp xếp giống backend: chờ duyệt theo submitted_at tăng dần, đã từ chối theo reviewed_at giảm dần. */
export async function listAuctions(params: AuctionReviewListParams = {}): Promise<AuctionReviewListResponse> {
  await mockDelay()
  const { page = 1, size = 10 } = params
  if (!Number.isInteger(page) || !Number.isInteger(size) || page < 1 || size < 1 || size > 100) {
    throw new ApiError(400, 'Invalid page or size (page >= 1, 1 <= size <= 100)')
  }
  const status = params.status?.trim().toUpperCase() || 'PENDING_REVIEW'
  if (status !== 'PENDING_REVIEW' && status !== 'REJECTED') {
    throw new ApiError(400, 'Status must be PENDING_REVIEW or REJECTED')
  }
  const keyword = params.keyword?.trim().toLowerCase() ?? ''
  const seller = params.seller?.trim().toLowerCase() ?? ''
  if (keyword.length > 100 || seller.length > 100) {
    throw new ApiError(400, 'Keyword or seller is too long (max 100 characters)')
  }
  let categoryName: string | null = null
  const categoryText = params.categoryId?.trim()
  if (categoryText) {
    const id = /^(?:cat-?)?0*(\d+)$/i.exec(categoryText)?.[1]
    if (!id) throw new ApiError(400, 'Invalid categoryId format')
    // Danh mục không tồn tại thì không có phiên nào khớp
    categoryName = MOCK_CATEGORIES.find((c) => c.categoryId === id)?.categoryName ?? ''
  }
  const from = vnDayStart(params.submittedFrom, 'submittedFrom')
  const toDay = vnDayStart(params.submittedTo, 'submittedTo')
  if (from !== null && toDay !== null && from > toDay) throw new ApiError(400, 'submittedFrom must not be after submittedTo')
  const toExclusive = toDay === null ? null : toDay + D

  const idKey = keyword.replace(/^auc-?/i, '')
  const time = (value: string | null) => (value ? Date.parse(value) : 0)
  const filtered = auctions
    .filter((a) => {
      if (a.status !== status) return false
      if (keyword && !(/^\d+$/.test(idKey) && a.auction_id.replace(/^AUC-?/i, '') === idKey) && !a.product_name.toLowerCase().includes(keyword)) return false
      if (categoryName !== null && a.category !== categoryName) return false
      if (seller && !(a.seller_name ?? '').toLowerCase().includes(seller)) return false
      const submitted = Date.parse(a.submitted_at ?? a.created_at)
      return (from === null || submitted >= from) && (toExclusive === null || submitted < toExclusive)
    })
    .sort((a, b) =>
      status === 'PENDING_REVIEW'
        ? Date.parse(a.submitted_at ?? a.created_at) - Date.parse(b.submitted_at ?? b.created_at)
        : time(b.reviewed_at) - time(a.reviewed_at),
    )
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

export async function getAuction(auctionId: string): Promise<AuctionReviewDetail> {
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
