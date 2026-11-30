// Can thiệp ngoại lệ của Admin: duyệt đề nghị huỷ phiên do nhóm AUCTION leo thang, giải phóng task treo.
// API dưới đây là đề xuất, chưa có trong API_LIST v0.6.
import type { CancelReasonCode } from './staffAuction'

export type EscalationStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface EvidenceFile {
  name: string
  url: string
  type: 'IMAGE' | 'PDF'
  size_bytes: number
}

export interface CancelEscalation {
  escalation_id: string
  auction_id: string
  product_name: string
  requested_by: { user_id: string; full_name: string; position: string | null }
  reason_code: CancelReasonCode
  reason_detail: string
  evidence: EvidenceFile[]
  requested_at: string
  status: EscalationStatus
  /** Luôn false: v0.8 không có tạm dừng phiên; phiên vẫn chạy trong lúc chờ Admin */
  auction_frozen?: boolean
  /** Tổng tiền cọc phải hoàn khi huỷ */
  deposit_refund_total: number
  bidder_count: number
  decided_at: string | null
  decision_reason: string | null
  /** v0.8: giá sàn và trạng thái phiên lúc xem */
  reserve_price?: number | null
  auction_status?: string
}

export interface CancelEscalationList {
  data: CancelEscalation[]
}

export interface InterventionSummary {
  pending_cancellations: number
  interventions_this_month: number
}

export interface ApproveCancelPayload {
  reason: string
  /** Tệp văn bản pháp lý đối chiếu (ảnh hoặc PDF), gửi thật lên backend để lưu và truy xuất lại */
  legal_document: File | null
  otp: string
}
