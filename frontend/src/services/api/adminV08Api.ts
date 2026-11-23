// Gọi API thật — Admin theo đặc tả v0.8: điểm uy tín (mục 8.4) và khiếu nại điểm.
import type { ReputationAppeal } from './staffV08Api'
import { request, toQuery } from './httpClient'

const enc = encodeURIComponent

export interface AdminReputationUser {
  user_id: string
  role: 'BUYER' | 'SELLER'
  name: string
  email: string
  score: number
  level: 'NORMAL' | 'WARNING' | 'RESTRICTED' | 'LOCKED'
  is_locked: boolean
  updated_at: string
}

export const reputationUsers = (params: { role?: string; level?: string; locked?: boolean; q?: string; page?: number; size?: number }) =>
  request<{ data: AdminReputationUser[]; pagination: { page: number; size: number; total: number } }>('GET',
    `/admin/reputation/users${toQuery({ ...params, locked: params.locked === undefined ? undefined : String(params.locked) })}`)

/** delta khác 0, bắt buộc lý do; điểm kẹp trong 0-100 */
export const adjustScore = (userId: string, role: string, delta: number, reason: string) =>
  request<Record<string, unknown>>('POST', `/admin/reputation/users/${enc(userId)}/adjust`, { role, delta, reason })

/** Mở khoá tài khoản bị khoá tự động: điểm mới từ 20 đến 100 */
export const unlockUser = (userId: string, role: string, score: number, reason: string) =>
  request<Record<string, unknown>>('POST', `/admin/reputation/users/${enc(userId)}/unlock`, { role, score, reason })

export const adminAppeals = (status?: string) => request<{ data: ReputationAppeal[] }>('GET', `/admin/reputation/appeals${toQuery({ status })}`)

export const approveAppeal = (appealId: string, note: string) =>
  request<ReputationAppeal>('POST', `/admin/reputation/appeals/${enc(appealId)}/approve`, { note })

/** Từ chối bắt buộc ghi chú */
export const rejectAppeal = (appealId: string, note: string) =>
  request<ReputationAppeal>('POST', `/admin/reputation/appeals/${enc(appealId)}/reject`, { note })
