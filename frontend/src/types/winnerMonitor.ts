// Theo dõi người thắng thanh toán trong hạn 24 giờ (BR-AUC-03/04, FR-DEP-04). Chỉ xem.
// API dưới đây là đề xuất, chưa có trong API_LIST v0.6.
import type { Pagination } from './common'
/** Trạng thái thanh toán của người thắng (trước đây ở types/winnerPayment, đã bỏ cùng API winner-payment không có ở backend) */
export type WinnerPaymentStatus = 'AWAITING_PAYMENT' | 'PAID' | 'TRANSACTION_NOT_COMPLETED'

/** FLAGGED: Tài chính gắn cờ nghi lỗi cổng thanh toán, hạn phạt tạm dừng cho tới khi đối soát xong */
export type MonitorStatus = WinnerPaymentStatus | 'FLAGGED'

export interface WinnerRow {
  auction_id: string
  product_name: string
  image_url: string | null
  /** Tên người thắng đã che bớt, vd. "Nguyễn H. Nam" */
  winner_display: string
  winner_tier: string | null
  /** Người thắng bị khoá / phạt uy tín */
  winner_penalized: boolean
  hammer_price: number
  deposit: number
  remaining_amount: number
  closed_at: string
  /** null: đang chờ người bán bổ sung dữ liệu, chưa tính giờ thanh toán */
  payment_due_at: string | null
  awaiting_seller_data?: boolean
  paid_at: string | null
  status: MonitorStatus
}

export interface TimelineEvent {
  at: string
  label: string
  description: string
  tone: 'ok' | 'warn' | 'bad' | 'info'
}

export interface WinnerDetail extends WinnerRow {
  flag: { raised_by: string; raised_at: string; note: string } | null
  timeline: TimelineEvent[]
}

export interface WinnerMonitorParams {
  status?: MonitorStatus
  keyword?: string
  page?: number
  size?: number
}

export interface WinnerMonitorList {
  data: WinnerRow[]
  pagination: Pagination
  summary: {
    awaiting: number
    awaiting_amount: number
    paid_today: number
    not_completed: number
    forfeited_amount: number
    flagged: number
  }
  counts: Record<'all' | MonitorStatus, number>
}
