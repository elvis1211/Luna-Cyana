// Gọi API thật — người mua gửi khiếu nại trả hàng (POST /buyer/complaints, multipart) và xem khiếu nại của mình
import type { ComplaintReason, ComplaintStatus } from '../../types/support'
import { request } from './httpClient'

export interface BuyerComplaintInput {
  /** "Đơn mua" dựng từ phiên đã thắng: backend tìm đơn qua phiên */
  auction_id: string
  reason: ComplaintReason
  statement: string
  seal_intact: boolean
  evidence: File[]
}

export interface BuyerComplaint {
  complaint_id: string
  order_id: string
  product_id: string
  product_name: string
  image_url: string | null
  reason: ComplaintReason
  status: ComplaintStatus
  created_at: string
  updated_at: string
  statement: string
  window_ends_at: string | null
}

export const createComplaint = (input: BuyerComplaintInput) => {
  const form = new FormData()
  form.append('auction_id', input.auction_id)
  form.append('reason', input.reason)
  form.append('statement', input.statement)
  form.append('seal_intact', String(input.seal_intact))
  input.evidence.forEach((f) => form.append('evidence', f))
  return request<BuyerComplaint>('POST', '/buyer/complaints', form)
}

export const listMyComplaints = () => request<{ data: BuyerComplaint[] }>('GET', '/buyer/complaints')
