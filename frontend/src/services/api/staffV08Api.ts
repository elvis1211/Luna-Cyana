// Gọi API thật — các thao tác Staff theo đặc tả v0.8: hàng đợi task (scope, giới hạn 5 task), kiểm tra hàng Premium, huỷ phiên theo
// ngưỡng, trả hàng ký gửi về Seller, sự kiện GHN của đơn Mua trên sàn, khiếu nại điểm uy tín, duyệt huỷ đơn bất khả kháng.
import type { Pagination } from '../../types/common'
import { request, toQuery } from './httpClient'

const enc = encodeURIComponent

// ------------------------------------------------------------------ task

export type TaskScope = 'UNCLAIMED' | 'MINE' | 'COLLEAGUES' | 'ALL'

export interface StaffTask {
  task_id: string
  queue: string
  task_type: string
  ref_type: string
  ref_id: number
  consignment_id: string | null
  status: 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED' | string
  assignee_id: string | null
  claimed_at: string | null
  lease_expires_at: string | null
  sla_due_at: string | null
  created_at: string
  closed_at: string | null
  result: string | null
}

export const listTasks = (params: { queue?: string; scope?: TaskScope; status?: string; page?: number; size?: number }) =>
  request<{ data: StaffTask[]; pagination: Pagination }>('GET', `/staff/tasks${toQuery({ ...params })}`)

/** 409 + code TASK_LIMIT_REACHED khi đã giữ đủ 5 task (trừ REVIEW) */
export const claimTask = (taskId: string) => request<StaffTask>('POST', `/staff/tasks/${enc(taskId)}/claim`)

export const releaseTask = (taskId: string) => request<StaffTask>('POST', `/staff/tasks/${enc(taskId)}/release`)

// ------------------------------------------------------------------ AUCTION: kiểm tra hàng Premium

export type PremiumDecision = 'MATCH' | 'ADJUST' | 'WITHDRAW' | 'REJECT'

export interface ProposalInput {
  opening_bid: number
  reserve_price: number
  estimate_low: number
  estimate_high: number
  bid_increment: number
  buy_now_price?: number | null
  appraisal_note?: string
}

/** Phải giữ task PREMIUM_CHECK. note bắt buộc trừ MATCH; proposal bắt buộc khi ADJUST */
export const premiumCheck = (consignmentId: string, decision: PremiumDecision, note: string, proposal: ProposalInput | null) =>
  request<Record<string, unknown>>('POST', `/staff/auction/consignments/${enc(consignmentId)}/premium-check`, { decision, note: note || null, proposal })

// ------------------------------------------------------------------ AUCTION: huỷ phiên

export interface CancelRequest {
  request_id: string
  auction_id: string
  product_name: string
  auction_status: string
  start_time: string
  end_time: string
  reserve_price: number
  threshold: number
  reason: string
  evidence: string[]
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' | 'VOID'
  direct: boolean
  bid_count: number
  refunded_deposits: number
  requested_by: { user_id: string; name: string }
  decided_by: { user_id: string; name: string } | null
  decided_at: string | null
  decision_note: string | null
  created_at: string
}

export interface CancelPolicy {
  cancellable: boolean
  reserve_price: number
  threshold: number
  requires_admin: boolean
  pending_request_id: string | null
}

export const cancelPolicy = (auctionId: string) => request<CancelPolicy>('GET', `/staff/auction/cancellations/policy/${enc(auctionId)}`)

/** Dưới ngưỡng: huỷ ngay, hoàn 100% cọc. Từ ngưỡng: đơn PENDING chờ Admin */
export const cancelAuction = (auctionId: string, reason: string, evidence: string[]) =>
  request<CancelRequest>('POST', `/staff/auctions/${enc(auctionId)}/cancel`, { reason, evidence })

export const listCancellations = (status?: string) =>
  request<{ data: CancelRequest[]; pagination: Pagination; threshold: number }>('GET', `/staff/auction/cancellations${toQuery({ status })}`)

export const withdrawCancellation = (requestId: string) => request<CancelRequest>('POST', `/staff/auction/cancellations/${enc(requestId)}/withdraw`)

// ------------------------------------------------------------------ OPERATIONS

export interface ConsignmentReturn {
  return_id: string
  consignment_id: string
  product_name: string
  seller_name: string
  reason: string
  shipping_paid_by: string
  status: 'PENDING' | 'HANDED_OVER' | 'DELIVERED' | 'RECEIVED'
  tracking_code: string | null
  created_at: string
  handed_over_at: string | null
  delivered_at?: string | null
  received_at?: string | null
}

export const consignmentReturns = (status?: string) =>
  request<{ data: ConsignmentReturn[] }>('GET', `/staff/warehouse/consignment-returns${toQuery({ status })}`)

/** GHN demo: GHN đã giao hàng trả về tới người bán (chưa có webhook GHN chiều trả hàng) */
export const ghnDemoReturnDelivered = (returnId: string) =>
  request<{ data: ConsignmentReturn[] }>('POST', `/staff/warehouse/consignment-returns/${enc(returnId)}/ghn-demo/delivered`)

/** Phải giữ task CONSIGNMENT_RETURN. Hệ thống tạo vận đơn GHN tới địa chỉ mặc định của người bán (không nhập mã tay) */
export const handOverReturn = (returnId: string, note?: string) =>
  request<Record<string, unknown>>('POST', `/staff/warehouse/consignment-returns/${enc(returnId)}/handover`, { note: note || null })

export interface StaffDirectOrder {
  order_id: string
  order_status: string
  payment_method: string | null
  order_time: string
  waybill_code: string
  waybill_created_at: string | null
  picked_up_at: string | null
  pickup_delayed: boolean
  total_amount: number
  product_name: string
  line_count: number
  seller_name: string | null
  buyer_name: string
}

export type GhnEvent = 'PICKED_UP' | 'DELIVERED' | 'DELIVERY_FAILED' | 'BUYER_REFUSED' | 'RETURNED_TO_SELLER'

export const directOrders = (params: { status?: string; delayed?: boolean }) =>
  request<{ data: StaffDirectOrder[] }>('GET', `/staff/orders/direct${toQuery({ status: params.status, delayed: params.delayed ? 'true' : undefined })}`)

export const ghnEvent = (orderId: string, event: GhnEvent, note: string) =>
  request<Record<string, unknown>>('POST', `/staff/orders/${enc(orderId)}/ghn-events`, { event, note: note || null })

/** GHN không lấy hàng sau 4 ngày: Staff huỷ, hoàn 100%, không phạt Seller (phải giữ task ORDER_PICKUP_DELAY) */
export const cancelForPickupDelay = (orderId: string, reason: string) =>
  request<Record<string, unknown>>('POST', `/staff/orders/${enc(orderId)}/pickup-delay/cancel`, { reason })

// ------------------------------------------------------------------ SUPPORT

export interface ReputationAppeal {
  appeal_id: string
  role: 'BUYER' | 'SELLER'
  status: 'PENDING_SUPPORT' | 'PENDING_ADMIN' | 'APPROVED' | 'REJECTED'
  reason: string
  created_at: string
  updated_at: string
  deduction: { history_id: string; delta: number; reason: string; reference_type: string | null; reference_id: string | null; created_at: string }
  support: { recommendation: 'ACCEPT' | 'REJECT'; note: string; at: string; by: string | null } | null
  decision: { verdict: string; note: string | null; at: string; by: string | null; reversal_history_id: string | null } | null
  user?: { user_id: string; name: string; email: string; is_locked: boolean; current_score: number }
}

export const reputationAppeals = (status?: string) =>
  request<{ data: ReputationAppeal[] }>('GET', `/staff/support/reputation-appeals${toQuery({ status })}`)

/** Phải giữ task REPUTATION_APPEAL; chuyển Admin duyệt */
export const proposeAppeal = (appealId: string, recommendation: 'ACCEPT' | 'REJECT', note: string) =>
  request<ReputationAppeal>('POST', `/staff/support/reputation-appeals/${enc(appealId)}/proposal`, { recommendation, note })

/** Duyệt huỷ đơn bất khả kháng của Seller (phải giữ task ORDER_CANCEL_REVIEW): waive = true miễn trừ điểm */
export const decideOrderCancellation = (orderId: string, waive: boolean, note: string) =>
  request<Record<string, unknown>>('POST', `/staff/support/order-cancellations/${enc(orderId)}/decision`, { waive, note })
