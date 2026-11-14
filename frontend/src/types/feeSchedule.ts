// Biểu phí dịch vụ ký gửi theo tier giá trị thẩm định (BR-FEE-01; mức phí còn chờ chốt BR-FEE-03).
// Tách biệt với phí bán trực tiếp và hoa hồng gõ búa. API dưới đây là đề xuất, chưa có trong API_LIST v0.6.

export type FeeScheduleStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'

export interface FeeTier {
  tier_id: string
  name: string
  /** Giá trị thẩm định từ (VND, bao gồm) */
  min_value: number
  /** Đến (VND, bao gồm); null = trở lên */
  max_value: number | null
  /** Phần trăm, vd. 5 = 5% */
  online_rate: number
  premium_rate: number
  vat_rate: number
  /** yyyy-mm-dd */
  effective_from: string
  note: string | null
}

export type FeeTierInput = Omit<FeeTier, 'tier_id'>

export interface FeeSchedule {
  version: string
  status: FeeScheduleStatus
  tiers: FeeTier[]
  created_by: string
  updated_at: string
  /** Ghi chú khi gửi duyệt */
  note: string | null
  decided_by: string | null
  decision_note: string | null
  decided_at: string | null
}

export interface FeeScheduleOverview {
  /** Bản đang soạn / chờ duyệt; null khi chưa có */
  draft: FeeSchedule | null
  /** Bản đã duyệt đang áp dụng; null = chưa chốt mức phí */
  active: FeeSchedule | null
  /** Các phiên bản trước, mới nhất trước */
  history: FeeSchedule[]
}
