// Gọi API thật — Return / Support v0.8 (mục 7.2-7.3): trả theo số lượng, Buyer gửi trả trong 7 ngày, Seller phản hồi và xác nhận
// đã nhận hàng trả, Support phân loại hư hỏng, chốt hàng trả về Seller, ghi khiếu nại GHN (demo).
import type { ComplaintDetail, ComplaintReason, DamageCause, GhnClaimStatus } from '../../types/support'
import { request } from './httpClient'

const enc = encodeURIComponent

/** Khiếu nại của Buyer / Seller (bản rút gọn của ComplaintDetail mà backend trả cho từng vai) */
export type PartyComplaint = Pick<ComplaintDetail,
  'complaint_id' | 'reason' | 'defect_label' | 'status' | 'created_at' | 'updated_at' | 'statement' | 'evidence' | 'decision' | 'window_ends_at'
  | 'quantity' | 'return_to' | 'ship_back_by' | 'shipped_back_at' | 'ship_back_tracking' | 'returned_at' | 'damage_cause'
  | 'seller_response' | 'return_shipping_payer' | 'return_shipping_fee' | 'return_condition_ok' | 'ghn_claim' | 'return_waybill'> & {
  order_id: string
  product_id: string
  product_name: string
  image_url: string | null
  refund?: ComplaintDetail['refund']
  shipment?: ComplaintDetail['shipment']
}

// ------------------------------------------------------------------ Buyer

/** Return cho đơn Mua trên sàn (order_id + product_id); quantity để trống = cả số đã mua */
export const createForOrder = (input: { orderId: string; productId: string; quantity?: number; reason: ComplaintReason; statement: string; sealIntact: boolean; evidence: File[] }) => {
  const form = new FormData()
  form.append('order_id', input.orderId)
  form.append('product_id', input.productId)
  if (input.quantity) form.append('quantity', String(input.quantity))
  form.append('reason', input.reason)
  form.append('statement', input.statement)
  form.append('seal_intact', String(input.sealIntact))
  input.evidence.forEach((f) => form.append('evidence', f))
  return request<PartyComplaint>('POST', '/buyer/complaints', form)
}

export const myComplaints = () => request<{ data: PartyComplaint[] }>('GET', '/buyer/complaints')

/** Buyer báo đã gửi hàng trả (trong hạn ship_back_by) */
export const shipBack = (complaintId: string, trackingCode: string) =>
  request<PartyComplaint>('POST', `/buyer/complaints/${enc(complaintId)}/ship-back`, { tracking_code: trackingCode || null })

// ------------------------------------------------------------------ Seller

export const sellerComplaints = (status?: string) =>
  request<{ data: PartyComplaint[] }>('GET', `/seller/complaints${status ? `?status=${enc(status)}` : ''}`)

export const sellerRespond = (complaintId: string, statement: string, evidence: File[]) => {
  const form = new FormData()
  form.append('statement', statement)
  evidence.forEach((f) => form.append('evidence', f))
  return request<PartyComplaint>('POST', `/seller/complaints/${enc(complaintId)}/response`, form)
}

/** conditionOk = false (bắt buộc note) thì chờ Support xem lại, chưa hoàn tiền */
export const sellerReceived = (complaintId: string, conditionOk: boolean, note: string) =>
  request<PartyComplaint>('POST', `/seller/complaints/${enc(complaintId)}/received`, { condition_ok: conditionOk, note: note || null })

// ------------------------------------------------------------------ Staff SUPPORT

/** Chấp nhận kèm phân loại hư hỏng (bắt buộc khi lý do DAMAGED) */
export const accept = (complaintId: string, note: string, damageCause: DamageCause | null) =>
  request<ComplaintDetail>('POST', `/staff/complaints/${enc(complaintId)}/accept`, { note, damage_cause: damageCause })

/** Chốt hàng trả về Seller: REFUND chuyển Finance hoàn tiền, REJECT đóng không hoàn */
export const returnReview = (complaintId: string, decision: 'REFUND' | 'REJECT', note: string) =>
  request<ComplaintDetail>('POST', `/staff/complaints/${enc(complaintId)}/return-review`, { decision, note })

export const ghnClaim = (complaintId: string, status: GhnClaimStatus, amount: number | null, note: string) =>
  request<ComplaintDetail>('POST', `/staff/complaints/${enc(complaintId)}/ghn-claim`, { status, amount, note: note || null })
