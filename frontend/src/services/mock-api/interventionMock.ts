// Mock API — Can thiệp ngoại lệ: đề nghị huỷ phiên do nhóm AUCTION leo thang chờ Admin duyệt.
import catArt from '../../assets/luna/cat-art.jpg'
import catLaptop from '../../assets/luna/cat-laptop.jpg'
import catWatch from '../../assets/luna/cat-watch.jpg'
import catAntique from '../../assets/luna/cat-antique.jpg'
import { ApiError } from '../apiError'
import type { ApproveCancelPayload, CancelEscalation, CancelEscalationList, EscalationStatus, InterventionSummary } from '../../types/intervention'
import { recordAudit } from './adminStaffMock'
import { mockDelay } from './mockUtils'

/** Trùng mã OTP vận hành của mock giám sát phiên */
const MOCK_ADMIN_OTP = '123456'
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

const escalations: CancelEscalation[] = [
  {
    escalation_id: 'ESC-12',
    auction_id: 'AUC-8812',
    product_name: 'Đồng hồ Patek Philippe Grandmaster Chime 6300G',
    requested_by: { user_id: 'USR-6', full_name: 'Lê Hoàng Sơn', position: 'Điều phối viên Đấu giá' },
    reason_code: 'OTHER',
    reason_detail:
      'Phát hiện bằng chứng gian lận đặt giá shill-bidding chéo từ tài khoản liên đới, vi phạm điều khoản minh bạch sàn. Ba tài khoản cùng thiết bị đẩy giá liên tục trong 20 phút cuối.',
    evidence: [
      { name: 'Biểu đồ lượt đặt giá.png', url: catLaptop, type: 'IMAGE', size_bytes: 412_000 },
      { name: 'Đối chiếu thiết bị.png', url: catWatch, type: 'IMAGE', size_bytes: 388_000 },
      { name: 'Nhật ký IP.png', url: catAntique, type: 'IMAGE', size_bytes: 296_000 },
    ],
    requested_at: ago(25),
    status: 'PENDING',
    auction_frozen: true,
    deposit_refund_total: 150_000_000,
    bidder_count: 5,
    decided_at: null,
    decision_reason: null,
  },
  {
    escalation_id: 'ESC-11',
    auction_id: 'AUC-8809',
    product_name: 'Tranh sơn mài "Hoàng hôn Tây Hồ" (Nguyễn Gia Trí)',
    requested_by: { user_id: 'USR-12', full_name: 'Đặng Bảo Ngọc', position: 'Chuyên viên giám sát' },
    reason_code: 'LEGAL_ORDER',
    reason_detail:
      'Chủ vật phẩm (Seller) rút quyền uỷ thác đột xuất do tranh chấp quyền thừa kế phát sinh, có trích lục toà án khẩn cấp yêu cầu tạm dừng giao dịch.',
    evidence: [
      { name: 'Trích lục toà án.png', url: catArt, type: 'IMAGE', size_bytes: 1_240_000 },
      { name: 'Văn bản rút uỷ thác.png', url: catAntique, type: 'IMAGE', size_bytes: 860_000 },
    ],
    requested_at: ago(62),
    status: 'PENDING',
    auction_frozen: true,
    deposit_refund_total: 48_000_000,
    bidder_count: 3,
    decided_at: null,
    decision_reason: null,
  },
]

let monthCount = 17
const ADMIN = { user_id: 'USR-4', user_name: 'admin_demo' }

function find(id: string) {
  const found = escalations.find((e) => e.escalation_id === id)
  if (!found) throw new ApiError(404, 'Không tìm thấy đề nghị')
  if (found.status !== 'PENDING') throw new ApiError(409, 'Đề nghị đã được xử lý')
  return found
}

export async function getInterventionSummary(): Promise<InterventionSummary> {
  await mockDelay()
  return { pending_cancellations: escalations.filter((e) => e.status === 'PENDING').length, interventions_this_month: monthCount }
}

export async function listCancelEscalations(status: EscalationStatus = 'PENDING'): Promise<CancelEscalationList> {
  await mockDelay()
  return { data: structuredClone(escalations.filter((e) => e.status === status)) }
}

export async function approveCancelEscalation(id: string, payload: ApproveCancelPayload): Promise<CancelEscalation> {
  await mockDelay()
  const e = find(id)
  if (payload.reason.trim().length < 20) throw new ApiError(400, 'Lý do huỷ phiên tối thiểu 20 ký tự')
  if (!payload.legal_document) throw new ApiError(400, 'Cần đính kèm văn bản pháp lý đối chiếu')
  if (payload.otp !== MOCK_ADMIN_OTP) throw new ApiError(403, 'Mã OTP không đúng')
  Object.assign(e, { status: 'APPROVED', decided_at: new Date().toISOString(), decision_reason: payload.reason.trim() })
  monthCount += 1
  recordAudit(ADMIN, 'AUCTION_CANCELLED', 'AUCTION', e.auction_id, payload.reason.trim(), { status: 'SUSPENDED' }, { status: 'CANCELLED', title: e.product_name })
  return structuredClone(e)
}

export async function rejectCancelEscalation(id: string, reason: string): Promise<CancelEscalation> {
  await mockDelay()
  const e = find(id)
  if (!reason.trim()) throw new ApiError(400, 'Vui lòng nhập lý do từ chối')
  Object.assign(e, { status: 'REJECTED', decided_at: new Date().toISOString(), decision_reason: reason.trim() })
  monthCount += 1
  return structuredClone(e)
}
