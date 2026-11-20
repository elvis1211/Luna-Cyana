// Điều chỉnh giá trị tồn kho hiện vật (hư hại, phục chế, xuất huỷ, sai lệch kiểm kê) với duyệt 2 cấp.
// API dưới đây là đề xuất, chưa có trong API_LIST v0.6.
import type { Pagination } from './common'

/** DECREASE: hư hại / hao mòn · INCREASE: phục chế · WRITE_OFF: xuất huỷ sau giám định · COUNT_DIFF: sai lệch kiểm kê */
export type AdjustmentType = 'DECREASE' | 'INCREASE' | 'WRITE_OFF' | 'COUNT_DIFF'

/** PENDING_L1: chờ người duyệt đầu tiên · PENDING_L2: đã duyệt L1, chờ người duyệt thứ hai (khoản từ ngưỡng) */
export type AdjustmentStatus = 'PENDING_L1' | 'PENDING_L2' | 'APPROVED' | 'REJECTED'

export interface VaultItem {
  item_id: string
  name: string
  image_url: string | null
  /** Giá trị bảo hiểm hiện tại (đã gồm các điều chỉnh đã duyệt) */
  insured_value: number
  location: string
  condition: string
}

export interface AdjustmentSigner {
  user_id: string
  name: string
  at: string
}

export interface InventoryAdjustment {
  adjustment_id: string
  item: VaultItem
  type: AdjustmentType
  /** Âm = giảm giá trị, dương = tăng */
  delta: number
  reason: string
  evidence: { name: string; size_bytes: number }[]
  status: AdjustmentStatus
  requires_l2: boolean
  created_by: AdjustmentSigner
  l1: AdjustmentSigner | null
  l2: AdjustmentSigner | null
  reject_reason: string | null
  /** Người đang đăng nhập là người tạo */
  created_by_me: boolean
  /** Người đang đăng nhập đã ký L1 */
  l1_by_me: boolean
}

export interface AdjustmentParams {
  status?: AdjustmentStatus
  keyword?: string
  page?: number
  size?: number
}

export interface AdjustmentList {
  data: InventoryAdjustment[]
  pagination: Pagination
  counts: Record<'all' | AdjustmentStatus, number>
  summary: {
    pending_l1: { count: number; amount: number }
    pending_l2: { count: number; amount: number }
    approved_today: { count: number; amount: number }
    rejected: { count: number; amount: number }
  }
  /** Từ mức này (giá trị tuyệt đối) cần người duyệt thứ hai; null = không còn bước duyệt (Đặc tả v0.7 bỏ duyệt kép) */
  l2_threshold: number | null
}

export interface AdjustmentInput {
  item_id: string
  type: AdjustmentType
  /** Giá trị tuyệt đối; với COUNT_DIFF dùng direction */
  amount: number
  direction: 'DECREASE' | 'INCREASE'
  reason: string
  evidence: File[]
}
