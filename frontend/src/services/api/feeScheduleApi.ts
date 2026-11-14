// Gọi API thật — Biểu phí dịch vụ ký gửi (API đề xuất, chưa có trong API_LIST v0.6)
import type { FeeScheduleOverview, FeeTierInput } from '../../types/feeSchedule'
import { request } from './httpClient'

const BASE = '/admin/fee-schedules/consignment'

export const getConsignmentFeeSchedule = () => request<FeeScheduleOverview>('GET', BASE)

/** Thêm bậc vào bản nháp (tạo bản nháp mới nếu chưa có); backend kiểm tra dải giá không chồng / không hở */
export const addFeeTier = (tier: FeeTierInput) => request<FeeScheduleOverview>('POST', `${BASE}/draft/tiers`, tier)

export const updateFeeTier = (tierId: string, tier: FeeTierInput) =>
  request<FeeScheduleOverview>('PUT', `${BASE}/draft/tiers/${encodeURIComponent(tierId)}`, tier)

export const deleteFeeTier = (tierId: string) => request<FeeScheduleOverview>('DELETE', `${BASE}/draft/tiers/${encodeURIComponent(tierId)}`)

/** Gửi bản nháp cho Trưởng Ban Thẩm Định phê duyệt; bản nháp bị khoá chỉnh sửa */
export const submitFeeSchedule = (note: string) => request<FeeScheduleOverview>('POST', `${BASE}/draft/submit`, { note })

/** Rút yêu cầu duyệt để sửa tiếp */
export const withdrawFeeSchedule = () => request<FeeScheduleOverview>('POST', `${BASE}/draft/withdraw`)
