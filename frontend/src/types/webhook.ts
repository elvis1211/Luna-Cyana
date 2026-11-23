// Nhật ký webhook / IPN nhận từ đối tác (VNPAY IPN, GHN callback) và phát lại sự kiện lỗi.
// Endpoint nhận đã có trong API_LIST (payment / topup / carrier callback); API nhật ký và phát lại dưới đây là đề xuất.
import type { Pagination } from './common'

export type WebhookSource = 'VNPAY' | 'GHN'

/** SUCCESS: xử lý xong · DUPLICATE: trùng idempotency key, bỏ qua · FAILED: lỗi phía hệ thống, phát lại được · REJECTED: sai chữ ký / sai số tiền, không phát lại */
export type WebhookResult = 'SUCCESS' | 'DUPLICATE' | 'FAILED' | 'REJECTED'

export interface WebhookEvent {
  event_id: string
  source: WebhookSource
  /** vd. IPN_PAYMENT_SUCCESS, delivered */
  event_type: string
  description: string
  /** Mã giao dịch / mã vận đơn của đối tác, dùng để đối soát */
  reference: string
  received_at: string
  http_method: 'GET' | 'POST'
  endpoint: string
  source_ip: string
  signature_valid: boolean
  idempotency_key: string
  result: WebhookResult
  /** Backend v0.8 chưa trả (VNPAY IPN luôn nhận HTTP 200, kết quả nằm ở response_code) */
  http_status?: number
  /** Mã RspCode trả cho VNPAY (00, 02, 97, 99…) */
  response_code?: string | null
  result_note: string
  attempts: number
  /** v0.8 không tự thử lại: Admin phát lại tay sự kiện FAILED */
  max_attempts?: number
  last_attempt_at?: string
  payload: Record<string, unknown>
  /** Phản hồi / lỗi của hệ thống khi xử lý */
  response_log?: string | null
}

export interface WebhookParams {
  keyword?: string
  source?: WebhookSource
  result?: WebhookResult
  /** yyyy-mm-dd theo giờ Việt Nam */
  date?: string
  page?: number
  size?: number
}

export interface WebhookList {
  data: WebhookEvent[]
  pagination: Pagination
  counts: { all: number; failed: number; vnpay: number; ghn: number }
}

export interface WebhookSummary {
  total_24h: number
  /** So với 24 giờ trước, 0.124 = +12,4% */
  change_rate: number
  peak_per_minute: number
  peak_at: string
  verified_rate: number
  verified_count: number
  signature_mismatch: number
  failed: number
  failed_by_source: Record<WebhookSource, number>
  deduped: number
}
