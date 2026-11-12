// Thanh toán của người thắng phiên: trả phần còn lại (giá chốt − cọc) trong 24 giờ (BR-AUC-03/04).
// Nguồn: Đặc tả bàn giao Dev §5.6 — POST /auctions/{id}/winner-payment.

export type WinnerPaymentStatus = 'AWAITING_PAYMENT' | 'PAID' | 'TRANSACTION_NOT_COMPLETED'

/** GET /auctions/{id}/winner-payment */
export interface WinnerPayment {
  auction_id: string
  product_name: string
  image_url: string | null
  /** Giá chốt (giá thắng hoặc giá Mua ngay) */
  winning_price: number
  /** Tiền cọc đã khoá, được cấn trừ */
  deposit_applied: number
  /** = winning_price − deposit_applied */
  remaining_amount: number
  /** Hạn thanh toán = lúc chốt phiên + 24 giờ */
  payment_due_at: string
  status: WinnerPaymentStatus
  paid_at: string | null
}

/** Body của POST /auctions/{id}/winner-payment (header: Idempotency-Key) */
export interface WinnerPaymentInput {
  /** Đơn hàng chỉ có VNPAY hoặc COD; phần còn lại của phiên đấu giá thanh toán trước nên chỉ nhận VNPAY */
  method: 'VNPAY'
  /** Địa chỉ nhận hàng đã lưu */
  address_id: string
}

export interface WinnerPaymentResult {
  status: WinnerPaymentStatus
  /** URL cổng VNPAY Sandbox để chuyển hướng; null khi đã thanh toán xong (mock) */
  payment_url: string | null
}
