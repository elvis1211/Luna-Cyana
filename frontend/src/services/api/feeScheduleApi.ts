// Gọi API thật — Biểu phí ký gửi v0.8 (/admin/fee-schedules/consignment)
import type { FeeScheduleOverview, FeeTierInput } from '../../types/feeSchedule'
import { request } from './httpClient'

const BASE = '/admin/fee-schedules/consignment'

export const getConsignmentFeeSchedule = () => request<FeeScheduleOverview>('GET', BASE)

/** Thêm bậc vào bản nháp (chưa có nháp thì backend tạo từ bản đang áp dụng / mức cấu hình) */
export const addFeeTier = (tier: FeeTierInput) => request<FeeScheduleOverview>('POST', `${BASE}/draft/tiers`, tier)

export const updateFeeTier = (tierId: string, tier: FeeTierInput) =>
  request<FeeScheduleOverview>('PUT', `${BASE}/draft/tiers/${encodeURIComponent(tierId)}`, tier)

export const deleteFeeTier = (tierId: string) => request<FeeScheduleOverview>('DELETE', `${BASE}/draft/tiers/${encodeURIComponent(tierId)}`)

/** Áp dụng bản nháp (bắt buộc ghi chú); backend kiểm tra các bậc liền nhau từ 0, bậc cuối không có trần */
export const publishFeeSchedule = (note: string) => request<FeeScheduleOverview>('POST', `${BASE}/draft/publish`, { note })

export const discardDraft = () => request<FeeScheduleOverview>('DELETE', `${BASE}/draft`)
