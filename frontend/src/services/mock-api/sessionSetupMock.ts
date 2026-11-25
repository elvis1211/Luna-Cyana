// =============================================================================
// MOCK API — Cấu hình & lên lịch phiên đấu giá mới (Staff nhóm AUCTION)
//   Có sẵn một bản nháp giống mockup (8 lô đồng hồ & trang sức). Bản nháp mất khi tải lại trang.
// =============================================================================
import type { EligibleLot, SessionDraft, SessionSaveResult, SessionSetup } from '../../types/staffAuction'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'
import { addPublishedSession } from './sessionListMock'

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=300&q=80`
const WATCH = 'Đồng hồ xa xỉ'
const JEWEL = 'Trang sức cao cấp'

type Row = [string, string, string, string, number]
const ROWS: Row[] = [
  ['Patek Philippe Grandmaster Chime 6300G', WATCH, 'Giấy khai sinh Patek 2021', 'photo-1523170335258-f5ed11844a49', 14_500_000_000],
  ['Audemars Piguet Royal Oak Perpetual Black Ceramic', WATCH, 'Full set & chứng nhận AP', 'photo-1524592094714-0f0654e20314', 7_200_000_000],
  ['Nhẫn Ngọc Lục Bảo Colombia 8.24 Carat Muzo Mine', JEWEL, 'Giám định SSEF & Gübelin Thụy Sĩ', 'photo-1605100804763-247f67b3557e', 6_800_000_000],
  ['Rolex Daytona Rainbow Everose Gold 116595RBOW', WATCH, 'Hộp sổ thẻ nguyên seal', 'photo-1547996160-81dfa63595aa', 5_900_000_000],
  ['Vòng cổ Kim cương Giọt nước Cartier Haute Joaillerie', JEWEL, 'Tổng trọng lượng 24,6ct F/VVS1', 'photo-1599643478518-a784e5dc4c8f', 4_100_000_000],
  ['Richard Mille RM 67-02 High Jump Mutaz Barshim', WATCH, 'Siêu nhẹ Carbon TPT & Quartz TPT', 'photo-1508685096489-7aacd43bd3b1', 3_600_000_000],
  ['Đôi bông tai Sapphire Hoàng gia Miến Điện 12.18ct', JEWEL, 'Kiểm định GIA Royal Blue', 'photo-1535632066927-ab7c9ab60908', 1_900_000_000],
  ['Vacheron Constantin Overseas Tourbillon Skeleton', WATCH, 'Hallmark of Geneva', 'photo-1524805444758-089113d48a6d', 1_300_000_000],
  // Hiện vật đã duyệt nhưng chưa gán vào phiên
  ['Omega Speedmaster Moonwatch 1969', WATCH, 'Sản xuất 1969, bộ máy Cal. 861', 'photo-1547996160-81dfa63595aa', 310_000_000],
  ['Nhẫn kim cương Cartier 2.1ct', JEWEL, 'Chứng thư GIA', 'photo-1605100804763-247f67b3557e', 980_000_000],
  ['Túi Hermès Kelly 28 Epsom', 'Túi xách hàng hiệu', 'Hóa đơn gốc 2022', 'photo-1584917865442-de89df76afd3', 560_000_000],
  ['Máy ảnh Leica M6 TTL bản Titan', 'Máy ảnh cổ', 'Hoạt động tốt', 'photo-1516035069371-29a1b244cc32', 145_000_000],
]

const round = (n: number) => Math.round(n / 10_000_000) * 10_000_000
const ceilTo = (n: number, step: number) => Math.ceil(n / step) * step

const LOTS: EligibleLot[] = ROWS.map(([title, category, note, photo, opening], i) => ({
  consignment_id: `cs-ses-${i + 1}`,
  title,
  image_url: img(photo),
  category,
  note,
  opening_bid: opening,
  reserve_price: round(opening * 0.9),
  estimate_low: round(opening * 1.1),
  estimate_high: round(opening * 1.35),
  bid_increment: ceilTo(opening * 0.05, 10_000),
  bid_increment_percent: 5,
  deposit: ceilTo(opening * 0.1, 10_000),
  buy_now_price: null,
}))

/** Ngày giờ giờ Việt Nam sau `days` ngày */
function vnAt(days: number, hh: number, mm: number) {
  const d = new Date(Date.now() + days * 86_400_000)
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d)
  return new Date(`${ymd}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`).toISOString()
}

const DEFAULTS: SessionDraft = {
  name: '',
  categories: [],
  foreword: '',
  starts_at: vnAt(7, 19, 30),
  ends_at: vnAt(7, 22, 30),
  anti_snipe: { enabled: true, window_seconds: 600, extend_minutes: 3, max_extensions: 0 },
  deposit_rate: 0.1,
  lot_ids: [],
}

let draft: SessionDraft | null = {
  ...DEFAULTS,
  name: 'Tuyệt tác Đồng hồ & Trang sức Thượng đỉnh Mùa Hè 2026',
  categories: [WATCH, JEWEL],
  foreword:
    'Bộ sưu tập độc bản quy tụ 08 hiện vật chế tác giới hạn từ Patek Philippe, Audemars Piguet cùng các dòng đá quý ngọc lục bảo Colombia nguyên bản có giấy giám định quốc tế SSEF.',
  lot_ids: LOTS.slice(0, 8).map((l) => l.consignment_id),
}
let savedAt: string | null = new Date(Date.now() - 25 * 60_000).toISOString()
let published = 0

function check(d: SessionDraft, strict: boolean) {
  if (d.name.length > 120) throw new ApiError(400, 'Tên phiên tối đa 120 ký tự')
  if (d.lot_ids.some((id) => !LOTS.some((l) => l.consignment_id === id))) throw new ApiError(400, 'Có hiện vật không còn khả dụng')
  if (!strict) return
  if (!d.name.trim()) throw new ApiError(400, 'Vui lòng nhập tên phiên')
  if (!d.lot_ids.length) throw new ApiError(400, 'Phiên cần ít nhất một lô')
  if (Date.parse(d.starts_at) <= Date.now()) throw new ApiError(400, 'Thời gian mở phiên phải ở tương lai')
  if (Date.parse(d.ends_at) <= Date.parse(d.starts_at)) throw new ApiError(400, 'Thời gian đóng phiên phải sau thời gian mở')
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function getSessionSetup(_sessionId?: string, _draftId?: string): Promise<SessionSetup> {
  await mockDelay()
  return {
    draft: draft && { ...draft, lot_ids: [...draft.lot_ids], categories: [...draft.categories] },
    draft_id: draft ? 'draft-031' : null,
    saved_at: savedAt,
    defaults: { ...DEFAULTS, starts_at: vnAt(7, 19, 30), ends_at: vnAt(7, 22, 30) },
    categories: [...new Set(LOTS.map((l) => l.category))],
    eligible_lots: LOTS,
    deposit_rate_options: [0.1],
    lot_target: 12,
  }
}

export async function deleteSessionDraft(): Promise<void> {
  await mockDelay()
  draft = null
  savedAt = null
}

export async function saveSessionDraft(next: SessionDraft): Promise<SessionSaveResult> {
  await mockDelay()
  check(next, false)
  draft = structuredClone(next)
  savedAt = new Date().toISOString()
  return { draft_id: 'draft-031', saved_at: savedAt, status: 'DRAFT', session_id: null }
}

export async function updateSession(sessionId: string, next: SessionDraft): Promise<SessionSaveResult> {
  await mockDelay()
  check(next, true)
  return { draft_id: sessionId, saved_at: new Date().toISOString(), status: 'SCHEDULED', session_id: sessionId }
}

export async function publishSession(next: SessionDraft): Promise<SessionSaveResult> {
  await mockDelay()
  check(next, true)
  draft = null
  savedAt = null
  published += 1
  const sessionId = `ses-new-${published}`
  const total = next.lot_ids.reduce((sum, id) => sum + (LOTS.find((l) => l.consignment_id === id)?.opening_bid ?? 0), 0)
  addPublishedSession(sessionId, next, total)
  return { draft_id: 'draft-031', saved_at: new Date().toISOString(), status: 'SCHEDULED', session_id: sessionId }
}
