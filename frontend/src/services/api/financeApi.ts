// API Staff nhóm FINANCE: dashboard giải ngân & đối soát COD. Backend chưa có các endpoint này (đề xuất).
import type {
  CodListParams,
  CodListResponse,
  CodReconcileResult,
  FinanceDashboard,
  GatewayCase,
  GatewayVerdict,
  PayoutDetail,
  PayoutListParams,
  PayoutListResponse,
  RecordRefundPayload,
  RefundClaim,
  RefundRecord,
  RevenueReport,
} from '../../types/finance'
import { request, toQuery } from './httpClient'

/** GET /staff/finance/dashboard — KPI giải ngân, khoản cần xử lý, đối soát COD gần đây (đề xuất, PAYOUT.VIEW) */
export const getFinanceDashboard = () => request<FinanceDashboard>('GET', '/staff/finance/dashboard')

/** GET /staff/payouts — danh sách khoản giải ngân theo trạng thái / nguồn / từ khóa, kèm số đếm từng tab (đề xuất, PAYOUT.VIEW) */
export const listPayouts = (params: PayoutListParams) =>
  request<PayoutListResponse>('GET', `/staff/payouts${toQuery({ ...params })}`)

/** GET /staff/payouts/{id} — chi tiết khoản giải ngân: đơn hàng, điều kiện, tính toán, quy trình duyệt (đề xuất, PAYOUT.VIEW) */
export const getPayout = (payoutId: string) => request<PayoutDetail>('GET', `/staff/payouts/${encodeURIComponent(payoutId)}`)

/** POST /staff/payouts/{id}/propose — bước 1: đề xuất giải ngân khoản đủ điều kiện từ ngưỡng duyệt kép (đề xuất, PAYOUT.APPROVE) */
export const proposePayout = (payoutId: string) =>
  request<PayoutDetail>('POST', `/staff/payouts/${encodeURIComponent(payoutId)}/propose`)

/** POST /staff/payouts/{id}/approve — bước 2: người duyệt thứ hai (khác người đề xuất) duyệt và giải ngân (đề xuất, PAYOUT.APPROVE) */
export const approvePayout = (payoutId: string) =>
  request<PayoutDetail>('POST', `/staff/payouts/${encodeURIComponent(payoutId)}/approve`)

/** POST /staff/payouts/{id}/release — giải ngân trực tiếp khoản dưới ngưỡng duyệt kép (đề xuất, PAYOUT.APPROVE) */
export const releasePayout = (payoutId: string) =>
  request<PayoutDetail>('POST', `/staff/payouts/${encodeURIComponent(payoutId)}/release`)

/** POST /staff/payouts/{id}/hold — tạm giữ khoản giải ngân kèm lý do (đề xuất, PAYOUT.APPROVE) */
export const holdPayout = (payoutId: string, reason: string) =>
  request<PayoutDetail>('POST', `/staff/payouts/${encodeURIComponent(payoutId)}/hold`, { reason })

/** POST /staff/payouts/{id}/unhold — bỏ tạm giữ do Finance đặt (khoản giữ vì khiếu nại chỉ gỡ khi khiếu nại kết thúc) */
export const unholdPayout = (payoutId: string, reason: string) =>
  request<PayoutDetail>('POST', `/staff/payouts/${encodeURIComponent(payoutId)}/unhold`, { reason })

/** GET /staff/cod/orders — đơn COD theo tab (chưa / đã đối soát), khoảng ngày giao, từ khóa (đề xuất, PAYOUT.VIEW) */
export const listCodOrders = (params: CodListParams) =>
  request<CodListResponse>('GET', `/staff/cod/orders${toQuery({ ...params })}`)

/** POST /staff/cod/reconcile — xác nhận đã nhận tiền thu hộ cho các đơn khớp số tiền (đề xuất, PAYOUT.APPROVE) */
export const reconcileCodOrders = (orderIds: string[]) =>
  request<CodReconcileResult>('POST', '/staff/cod/reconcile', { order_ids: orderIds })

/** GET /staff/refunds/claims — khiếu nại trả hàng đã chấp nhận, chờ ghi nhận hoàn tiền (đề xuất, REFUND.LIST) */
export const listRefundClaims = () => request<RefundClaim[]>('GET', '/staff/refunds/claims')

/** POST /staff/refunds — ghi nhận hoàn tiền cho một khiếu nại; số tiền không vượt giá trị đơn (REFUND.CREATE) */
export const recordRefund = (payload: RecordRefundPayload) => request<RefundRecord>('POST', '/staff/refunds', payload)

/** GET /staff/reports/revenue — doanh thu sàn theo ngày trong khoảng [from, to], kèm so sánh kỳ trước (đề xuất, REPORT.REVENUE.VIEW) */
export const getRevenueReport = (params: { from: string; to: string }) =>
  request<RevenueReport>('GET', `/staff/reports/revenue${toQuery({ ...params })}`)

/** GET /staff/payment-incidents — phiên có người thắng chưa thanh toán và có giao dịch lỗi cổng cần xác minh (đề xuất, PAYOUT.VIEW) */
export const listGatewayCases = () => request<GatewayCase[]>('GET', '/staff/payment-incidents')

/**
 * POST /staff/payment-incidents/{id}/verify — kết luận xác minh (đề xuất, PAYOUT.APPROVE):
 * GATEWAY_ERROR gia hạn thanh toán 24 giờ, không tịch thu cọc; NOT_GATEWAY_ERROR giữ hạn cũ, quá hạn áp dụng FR-DEP-04 / FR-CLOSE-01.
 */
export const verifyGatewayCase = (caseId: string, payload: { verdict: GatewayVerdict; note: string }) =>
  request<GatewayCase>('POST', `/staff/payment-incidents/${encodeURIComponent(caseId)}/verify`, payload)
