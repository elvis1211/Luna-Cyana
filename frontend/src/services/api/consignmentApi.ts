// Gọi API thật — dịch vụ ký gửi Online/Premium (Đặc tả bàn giao Dev §5.5)
import type {
  ConsignmentReturnDetail, ConsignmentDetail, ConsignmentSummary, CreateConsignmentInput, FeePaymentResult, RelistInput } from '../../types/consignment'
import { request } from './httpClient'
import type { DiscrepancyDecision } from '../../types/consignment'

const id = (value: string) => encodeURIComponent(value)

/** POST /seller/consignments — chỉ nhận sản phẩm APPROVED trong Kho Ký Gửi; không REVIEW lại (BR-INV-06) */
export const createConsignment = (body: CreateConsignmentInput) =>
  request<ConsignmentDetail>('POST', '/seller/consignments', body)

/** GET /seller/consignments */
export const listConsignments = () => request<{ data: ConsignmentSummary[] }>('GET', '/seller/consignments')

/** GET /consignments/{id} — kèm các version đề xuất và đơn gửi kho (Premium) */
export const getConsignment = (consignmentId: string) => request<ConsignmentDetail>('GET', `/consignments/${id(consignmentId)}`)

/** POST /consignments/{id}/proposals/{pid}/accept */
export const acceptProposal = (consignmentId: string, proposalId: string) =>
  request<ConsignmentDetail>('POST', `/consignments/${id(consignmentId)}/proposals/${id(proposalId)}/accept`)

/** POST /consignments/{id}/proposals/{pid}/request-revision — yêu cầu xem lại Reserve, không phát sinh phí */
export const requestRevision = (consignmentId: string, proposalId: string, reason: string) =>
  request<ConsignmentDetail>('POST', `/consignments/${id(consignmentId)}/proposals/${id(proposalId)}/request-revision`, { reason })

/** POST /consignments/{id}/withdraw — rút yêu cầu (sau khi đã trả phí Premium: chờ chốt BR-CON-02, backend chặn) */
export const withdrawConsignment = (consignmentId: string) =>
  request<ConsignmentDetail>('POST', `/consignments/${id(consignmentId)}/withdraw`)

/** POST /consignments/{id}/fee-payments — trả toàn bộ phí dịch vụ qua VNPAY; Premium tự sinh đơn gửi kho */
export const payServiceFee = (consignmentId: string, idempotencyKey: string) =>
  request<FeePaymentResult>('POST', `/consignments/${id(consignmentId)}/fee-payments`, undefined, { 'Idempotency-Key': idempotencyKey })

/** POST /seller/consignments/{id}/relist-requests — đấu giá lại sau UNSOLD, không thu thêm phí ký gửi (BR-CON-03) */
export const requestRelist = (consignmentId: string, input?: RelistInput) =>
  request<ConsignmentDetail>('POST', `/seller/consignments/${id(consignmentId)}/relist-requests`, input)

/** Seller phản hồi biên bản sai lệch nhập kho: chấp nhận hiện trạng hoặc khiếu nại (đề xuất) */
export const respondDiscrepancy = (consignmentId: string, decision: DiscrepancyDecision, note: string) =>
  request<ConsignmentDetail>('POST', `/seller/consignments/${id(consignmentId)}/inbound/discrepancy-response`, { decision, note })

/** GET /seller/consignments/{id}/return — theo dõi trả hàng ký gửi về người bán */
export const getConsignmentReturn = (consignmentId: string) =>
  request<ConsignmentReturnDetail>('GET', `/seller/consignments/${id(consignmentId)}/return`)

/** POST /seller/consignments/{id}/return/confirm-received — người bán xác nhận đã nhận lại hàng */
export const confirmReturnReceived = (consignmentId: string) =>
  request<ConsignmentReturnDetail>('POST', `/seller/consignments/${id(consignmentId)}/return/confirm-received`)
