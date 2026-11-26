import { request } from './httpClient'

/** Một đơn Mua trên sàn trong bảng doanh thu */
export interface DirectRevenueOrder {
  order_id: string
  product_name: string | null
  line_count: number
  order_status: string
  /** SOLD: đã giao · IN_PROGRESS: đang xử lý · AWAITING_PAYMENT: chờ VNPAY · RETURN: trả hàng · EXPIRED: hết hạn thanh toán · CANCELLED: huỷ / giao thất bại */
  bucket: 'SOLD' | 'IN_PROGRESS' | 'AWAITING_PAYMENT' | 'RETURN' | 'EXPIRED' | 'CANCELLED'
  /** Có tính vào doanh thu không (đơn trả hàng một phần đã hoàn tiền vẫn tính phần còn lại) */
  counted?: boolean
  /** Tiến trình trả hàng (chỉ đơn bucket RETURN) */
  return?: {
    complaint_id: string
    status: 'NEW' | 'AWAITING_RETURN' | 'REFUNDED' | string
    reason: string | null
    quantity: number | null
    requested_at: string | null
    accepted_at: string | null
    shipped_back_at: string | null
    received_at: string | null
    condition_ok: boolean | null
    refunded_at: string | null
    refunded_to_buyer: number
    /** Tiền hàng và phí sàn gốc của đơn, trước khi hoàn */
    original_gross?: number
    original_fee?: number
    /** Phí sàn sàn đã hoàn lại cho bạn vì đơn bị trả */
    fee_refunded?: number
    /** Phí gửi trả bạn chịu; settled = đã trừ vào khoản giải ngân, chưa thì trừ vào khoản sau */
    return_shipping_charge?: number
    return_shipping_settled?: boolean
    /** Đã trừ thẳng vào Ví Luna Cyana (ví đủ số dư); false = trừ vào khoản giải ngân */
    return_shipping_from_wallet?: boolean
  } | null
  payment_method: string | null
  order_time: string
  delivered_at: string | null
  /** Tiền hàng (đã trừ phần hoàn cho người mua nếu có payout) */
  gross: number
  /** Phí sàn 6% + 3.000đ */
  platform_fee: number
  /** Thực nhận = tiền hàng - phí */
  net: number
  /** NOT_ELIGIBLE / ELIGIBLE / ON_HOLD / RELEASED / CANCELLED; null khi chưa giao */
  payout_status: string | null
  released_at: string | null
  /** Chỉ có ở đơn huỷ / hết hạn / hoàn: ai đóng đơn, lúc nào, lý do, tiền đã hoàn cho người mua */
  closed?: {
    /** BUYER / SELLER / SYSTEM / STAFF */
    by: string | null
    at: string | null
    reason: string | null
    /** UNPAID / PENDING / PAID / HELD / REFUNDED */
    payment_status: string | null
    refunded_to_buyer: number
    seller_penalty_points: number | null
  } | null
}

export interface DirectRevenue {
  summary: {
    sold_gross: number
    sold_fee: number
    sold_net: number
    sold_count: number
    /** Đã vào ví (payout RELEASED) */
    paid_out: number
    /** Thực nhận của đơn đã giao, chưa giải ngân (đang giữ 7 ngày / chờ duyệt) */
    awaiting_payout: number
    /** Phí gửi trả bạn chịu (đã trừ khỏi thực nhận); open = phần chưa thu được */
    return_charges?: number
    return_charges_open?: number
    in_progress_gross: number
    in_progress_count: number
    cancelled_count: number
    return_count?: number
    expired_count?: number
  }
  /** 6 tháng gần nhất, yyyy-MM */
  months: { month: string; gross: number; count: number }[]
  orders: DirectRevenueOrder[]
}

/** GET /seller/revenue/direct-sale — doanh thu Mua trên sàn của Seller (tách khỏi đấu giá) */
export const directSaleRevenue = () => request<DirectRevenue>('GET', '/seller/revenue/direct-sale')
