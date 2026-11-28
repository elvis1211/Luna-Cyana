// Gọi API thật — chức năng tài khoản theo đặc tả v0.8: sổ điểm uy tín và khiếu nại điểm (mục 8), Seller không tái đấu giá (mục 6.7).
import type { Pagination } from '../../types/common'
import type { ConsignmentDetail } from '../../types/consignment'
import { request, toQuery } from './httpClient'

export type ReputationLevel = 'NORMAL' | 'WARNING' | 'RESTRICTED' | 'LOCKED'

export interface ReputationScore {
  role: 'BUYER' | 'SELLER'
  initial_score: number
  score: number
  updated_at: string
  level: ReputationLevel
}

export interface ReputationEntry {
  history_id: string
  role: 'BUYER' | 'SELLER'
  delta: number
  reason: string
  reference_type: string | null
  reference_id: string | null
  score_before: number
  score_after: number
  created_at: string
  /** Hạn gửi khiếu nại (7 ngày kể từ khi bị trừ); null với dòng cộng điểm */
  appealable_until: string | null
}

export interface ReputationMe {
  scores: ReputationScore[]
  history: ReputationEntry[]
  pagination: Pagination
}

export interface MyAppeal {
  appeal_id: string
  role: 'BUYER' | 'SELLER'
  status: 'PENDING_SUPPORT' | 'PENDING_ADMIN' | 'APPROVED' | 'REJECTED'
  reason: string
  created_at: string
  deduction: { history_id: string; delta: number; reason: string; created_at: string }
  support: { recommendation: string; note: string; at: string } | null
  decision: { verdict: string; note: string | null; at: string } | null
}

export const reputationMe = (role?: 'BUYER' | 'SELLER', page = 1, size = 20) =>
  request<ReputationMe>('GET', `/reputation/me${toQuery({ role, page, size })}`)

/** Khiếu nại một lần bị trừ điểm (trong 7 ngày); Support đề xuất, Admin duyệt */
export const createAppeal = (historyId: string, reason: string) =>
  request<MyAppeal>('POST', '/reputation/appeals', { history_id: historyId, reason })

export const myAppeals = () => request<{ data: MyAppeal[] }>('GET', '/reputation/appeals')

/** Rút yêu cầu đấu giá lại chưa được lên lịch: trả lại quyền miễn phí hoặc hoàn phí đã trừ */
export const withdrawRelist = (consignmentId: string) =>
  request<ConsignmentDetail>('POST', `/seller/consignments/${encodeURIComponent(consignmentId)}/relist-requests/withdraw`)

/** Không tái đấu giá sau UNSOLD / Winner bùng: đóng hồ sơ, hoàn phí một lần nếu còn quyền lợi (Online 100%, Premium 80%) */
export const declineRelist = (consignmentId: string) =>
  request<ConsignmentDetail>('POST', `/seller/consignments/${encodeURIComponent(consignmentId)}/decline-relist`)
