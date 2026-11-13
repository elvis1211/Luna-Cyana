// =============================================================================
// MOCK API — Xét duyệt & đề xuất giá một hồ sơ ký gửi (Staff nhóm AUCTION)
//   Dữ liệu dựng từ hàng đợi ký gửi (consignmentQueueMock). Chỉ người đang giữ task mới được chốt
//   (giống requireLease ở backend: 409 nếu không giữ task).
// =============================================================================
import type { AppraisalImage, AppraisalOutcome, ConsignmentAppraisal, ConsignmentQueueItem, PricingProposal } from '../../types/staffAuction'
import { ApiError } from '../apiError'
import { findMockQueueItem, isMockTaskMine } from './consignmentQueueMock'
import { mockDelay } from './mockUtils'

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=85`
const inDays = (d: number, hour: number) => {
  const t = new Date()
  t.setDate(t.getDate() + d)
  t.setHours(hour, 0, 0, 0)
  return t.toISOString()
}

const SESSIONS = [
  { session_id: 'ses-29', name: 'Cổ vật & Di sản Á Đông', starts_at: inDays(5, 19) },
  { session_id: 'ses-30', name: 'Đồng hồ & Trang sức cao cấp', starts_at: inDays(8, 20) },
  { session_id: 'ses-31', name: 'Mỹ thuật Đông Dương', starts_at: inDays(12, 19) },
  { session_id: 'ses-32', name: 'Đêm sưu tầm tổng hợp', starts_at: inDays(16, 20) },
]

/** Thông tin chuyên môn theo danh mục (hồ sơ đầu tiên — bình Chu Đậu — có dữ liệu đầy đủ như mockup) */
const BY_CATEGORY: Record<string, Partial<ConsignmentAppraisal> & { extra?: AppraisalImage[] }> = {
  'Cổ vật gốm sứ': {
    origin: 'Chu Đậu (Hải Dương)',
    era: 'Thế kỷ XV (Thời Lê Sơ)',
    dimensions: 'Cao 34,5cm · Đường kính 18,2cm',
    certificate: { issuer: 'Viện Bảo tàng Lịch sử Quốc gia', url: null },
    verified_registry: true,
    analysis: {
      title: 'Tóm tắt kết quả phân tích quang phổ huỳnh quang tia X (XRF)',
      summary:
        'Hàm lượng khoáng chất men tự nhiên tương thích tuyệt đối với lớp bùn khoáng sông Thái Bình thế kỷ XV. Không phát hiện dấu hiệu tái tráng men tổng hợp hoặc can thiệp hoá học hiện đại.',
    },
    extra: [
      { url: img('photo-1578749556568-bc2c40e68b61'), caption: 'Hoa văn men lam' },
      { url: img('photo-1610701596007-11502861dcfa'), caption: 'Trôn bình & cốt gốm' },
      { url: img('photo-1565193566173-7a0ee3dbe261'), caption: 'Vết rạn tự nhiên cổ' },
    ],
    price_history_label: 'Gốm Chu Đậu thế kỷ XV',
  },
  'Đồng hồ cao cấp': {
    origin: 'Thụy Sĩ',
    era: 'Sản xuất 2023',
    certificate: { issuer: 'Trung tâm kiểm định đồng hồ BLUEMOON', url: null },
    analysis: {
      title: 'Kết quả kiểm tra bộ máy',
      summary: 'Bộ máy chạy chuẩn COSC, sai số +2 giây/ngày. Số serial khớp giấy bảo hành, không phát hiện linh kiện thay thế.',
    },
    price_history_label: 'Đồng hồ cùng dòng',
  },
}

const GENERIC: Partial<ConsignmentAppraisal> = {
  origin: 'Đang xác minh',
  era: 'Đang xác minh',
  certificate: null,
  verified_registry: false,
  analysis: null,
  price_history_label: 'Lô tương tự',
}

/** Kết quả đã chốt của từng hồ sơ (mất khi tải lại trang) */
const outcomes = new Map<string, NonNullable<ConsignmentAppraisal['outcome']>>()

const round = (n: number, step: number) => Math.round(n / step) * step

function build(item: ConsignmentQueueItem): ConsignmentAppraisal {
  const meta = { ...GENERIC, ...BY_CATEGORY[item.category] }
  const target = item.proposed_price
  const opening = round(target * 1.077, 10_000_000)
  const history = [0.62, 0.7, 0.78, 0.92].map((k) => round(target * k, 10_000_000))
  return {
    consignment_id: item.consignment_id,
    task_id: item.task_id,
    task_status: item.status,
    assignee: item.assignee,
    claimed_at: item.claimed_at,
    lease_expires_at: item.lease_expires_at,
    title: item.title,
    category: item.category,
    origin: meta.origin ?? '',
    era: meta.era ?? '',
    dimensions: meta.dimensions ?? null,
    certificate: meta.certificate ?? null,
    verified_registry: meta.verified_registry ?? false,
    images: [{ url: item.image_url.replace('w=400&q=80', 'w=1200&q=85'), caption: 'Ảnh tổng thể toàn diện' }, ...(meta.extra ?? [])],
    analysis: meta.analysis ?? null,
    owner: { name: item.owner_name, tier: item.owner_tier, escrow_active: item.owner_tier !== null, items_sold: 14 },
    seller_target: target,
    seller_reserve: round(target * 0.892, 10_000_000),
    deposit_rate: 0.1,
    suggestion: {
      opening_bid: opening,
      estimate_low: round(target * 1.15, 10_000_000),
      estimate_high: round(target * 1.46, 10_000_000),
      reserve_price: round(target * 0.923, 10_000_000),
      bid_increment: round(target * 0.03, 5_000_000) || 5_000_000,
    },
    sessions: SESSIONS,
    price_history: [
      { label: 'Q1/25', value: history[0] },
      { label: 'Q3/25', value: history[1] },
      { label: 'Q1/26', value: history[2] },
      { label: 'Dự báo Q3/26', value: history[3], forecast: true },
    ],
    price_history_label: meta.price_history_label ?? 'Lô tương tự',
    outcome: outcomes.get(item.consignment_id) ?? null,
  }
}

function load(consignmentId: string) {
  const item = findMockQueueItem(consignmentId)
  if (!item) throw new ApiError(404, 'Không tìm thấy hồ sơ ký gửi')
  return item
}

function requireHeld(item: ConsignmentQueueItem) {
  if (item.status !== 'IN_PROGRESS' || !isMockTaskMine(item)) {
    throw new ApiError(409, 'Bạn chưa nhận hồ sơ này hoặc hồ sơ đã được xử lý')
  }
}

function finish(item: ConsignmentQueueItem, type: AppraisalOutcome, proposal: PricingProposal | null, note: string | null) {
  // Task đóng lại; yêu cầu kiểm định tại kho sẽ sinh task mới cho nhóm OPERATIONS (ngoài phạm vi mock)
  item.status = 'DONE'
  outcomes.set(item.consignment_id, { type, at: new Date().toISOString(), proposal, note })
  return build(item)
}

export async function getConsignmentAppraisal(consignmentId: string): Promise<ConsignmentAppraisal> {
  await mockDelay()
  return build(load(consignmentId))
}

export async function submitPricingProposal(consignmentId: string, payload: PricingProposal): Promise<ConsignmentAppraisal> {
  await mockDelay()
  const item = load(consignmentId)
  requireHeld(item)
  const reserve = build(item).seller_reserve
  if (payload.estimate_low >= payload.estimate_high) throw new ApiError(400, 'Dải giá ước tính không hợp lệ')
  if (payload.reserve_price < reserve) throw new ApiError(400, 'Giá bảo lưu thấp hơn mức chủ hàng cam kết')
  if (payload.bid_increment <= 0 || payload.opening_bid <= 0) throw new ApiError(400, 'Giá khởi điểm và bước giá phải lớn hơn 0')
  if (!SESSIONS.some((s) => s.session_id === payload.session_id)) throw new ApiError(400, 'Phiên đấu giá không hợp lệ')
  return finish(item, 'PROPOSED', payload, null)
}

export async function requestWarehouseInspection(consignmentId: string, note: string): Promise<ConsignmentAppraisal> {
  await mockDelay()
  const item = load(consignmentId)
  requireHeld(item)
  if (!note.trim()) throw new ApiError(400, 'Vui lòng ghi rõ hạng mục cần kiểm định')
  return finish(item, 'INSPECTION_REQUESTED', null, note.trim())
}

export async function rejectConsignment(consignmentId: string, reason: string): Promise<ConsignmentAppraisal> {
  await mockDelay()
  const item = load(consignmentId)
  requireHeld(item)
  if (!reason.trim()) throw new ApiError(400, 'Vui lòng nhập lý do từ chối')
  return finish(item, 'REJECTED', null, reason.trim())
}
