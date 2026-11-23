// Biểu phí ký gửi v0.8 (mục 5.2, 7.5; BR-FEE-01/03): phí cố định Online / Premium theo bậc Giá trị thị trường thẩm định.
// Admin soạn bản nháp rồi áp dụng; báo giá lưu phiên bản biểu phí lúc gửi nên đổi biểu phí không ảnh hưởng hồ sơ cũ.

export type FeeScheduleStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED'

export interface FeeTier {
  /** null với bậc lấy từ cấu hình (chưa áp dụng biểu phí nào) */
  tier_id: string | null
  /** TIER_1, TIER_2... theo thứ tự giá trị */
  code: string | null
  name: string
  /** Giá trị thẩm định từ (VND, bao gồm) */
  min_value: number
  /** Đến (VND, không bao gồm); null = trở lên */
  max_value: number | null
  online_fee: number
  premium_fee: number
  note: string | null
}

export type FeeTierInput = Omit<FeeTier, 'tier_id' | 'code'>

export interface FeeSchedule {
  version: string
  status: FeeScheduleStatus
  tiers: FeeTier[]
  created_by: string
  updated_at: string
  /** Ghi chú khi áp dụng */
  note: string | null
  published_by: string | null
  published_at: string | null
  archived_at: string | null
}

export interface FeeScheduleOverview {
  draft: FeeSchedule | null
  active: FeeSchedule | null
  history: FeeSchedule[]
  /** Mức trong cấu hình, đang dùng khi chưa áp dụng biểu phí nào */
  config_default: { tiers: FeeTier[] } | null
}
