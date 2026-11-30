// Gọi API thật — Can thiệp ngoại lệ của Admin (API đề xuất, chưa có trong API_LIST v0.6)
import type { ApproveCancelPayload, CancelEscalation, CancelEscalationList, EscalationStatus, InterventionSummary } from '../../types/intervention'
import { request, toQuery } from './httpClient'

const id = (value: string) => encodeURIComponent(value)

export const getInterventionSummary = () => request<InterventionSummary>('GET', '/admin/interventions/summary')

/** Đề nghị huỷ phiên nhóm AUCTION gửi lên, mới nhất trước */
export const listCancelEscalations = (status: EscalationStatus = 'PENDING') =>
  request<CancelEscalationList>('GET', `/admin/interventions/auction-cancellations${toQuery({ status })}`)

/** Bước 2/2: huỷ toàn bộ phiên, hoàn 100% tiền cọc, ghi audit AUCTION_CANCELLED */
export const approveCancelEscalation = (escalationId: string, payload: ApproveCancelPayload) => {
  // multipart: tệp văn bản được backend lưu thật, đường dẫn ghi vào quyết định và audit (trước đây chỉ gửi tên tệp)
  const form = new FormData()
  form.append('reason', payload.reason)
  form.append('otp', payload.otp)
  if (payload.legal_document) form.append('legal_document', payload.legal_document)
  return request<CancelEscalation>('POST', `/admin/interventions/auction-cancellations/${id(escalationId)}/approve`, form)
}

/** Từ chối đề nghị: phiên vẫn tạm dừng, nhóm AUCTION quyết định mở lại */
export const rejectCancelEscalation = (escalationId: string, reason: string) =>
  request<CancelEscalation>('POST', `/admin/interventions/auction-cancellations/${id(escalationId)}/reject`, { reason })
