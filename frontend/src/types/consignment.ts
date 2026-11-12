// Dịch vụ ký gửi đấu giá Online / Premium (Đặc tả nghiệp vụ v0.7 §9–§11, Đặc tả bàn giao Dev §3 và §5.5).
// Seller chọn sản phẩm đã duyệt trong Kho Ký Gửi → AUCTION Staff đề xuất giá/phí → Seller đồng ý + trả phí
// → (Premium: gửi hàng về kho, OPERATIONS xác nhận nhận) → AUCTION lên lịch phiên.

export type ConsignmentServiceType = 'ONLINE' | 'PREMIUM'

export type ConsignmentStatus =
  | 'SUBMITTED'
  | 'PROPOSED'
  | 'REVISION_REQUESTED'
  | 'ACCEPTED'
  | 'FEE_PAID'
  | 'INBOUND_CREATED'
  | 'RECEIVED'
  | 'DISCREPANCY'
  | 'SCHEDULED'
  | 'UNSOLD'
  | 'WITHDRAWN'

/** Đề xuất của AUCTION Staff; mỗi lần cập nhật là một version mới */
export interface ConsignmentProposal {
  proposal_id: string
  version: number
  /** Tier theo giá trị thị trường đã thẩm định — căn cứ tính phí dịch vụ (BR-FEE-01) */
  market_value_tier: string
  assessed_market_value: number
  starting_price: number
  /** Bắt buộc (BR-AUC-01) */
  reserve_price: number
  buy_now_price: number | null
  /** Phí dịch vụ ký gửi theo tier; mức phí chi tiết còn chờ chốt (BR-FEE-03) */
  service_fee: number
  note: string | null
  created_at: string
  status: 'ACTIVE' | 'ACCEPTED' | 'SUPERSEDED'
}

/** Đơn gửi hàng về kho Akatsuki (chỉ Premium, BR-CON-04) */
export interface InboundOrder {
  inbound_id: string
  tracking_code: string
  status: 'CREATED' | 'IN_TRANSIT' | 'RECEIVED' | 'DISCREPANCY'
  received_at: string | null
  discrepancy_report: string | null
}

export interface ConsignmentSummary {
  consignment_id: string
  product_id: string
  product_name: string
  cover_url: string | null
  service_type: ConsignmentServiceType
  status: ConsignmentStatus
  created_at: string
  updated_at: string
}

export interface ConsignmentDetail extends ConsignmentSummary {
  /** Giá Seller mong muốn / đề nghị Reserve (tuỳ chọn) */
  desired_reserve: number | null
  proposals: ConsignmentProposal[]
  /** Lý do Seller yêu cầu xem lại gần nhất */
  revision_reason: string | null
  fee_paid_at: string | null
  inbound: InboundOrder | null
  /** Phiên đã lên lịch (khi SCHEDULED) */
  auction_id: string | null
  auction_start_at: string | null
}

export interface CreateConsignmentInput {
  /** Phải là sản phẩm APPROVED trong Kho Ký Gửi (BR-INV-06) */
  product_id: string
  service_type: ConsignmentServiceType
  desired_reserve: number | null
}

export interface FeePaymentResult {
  /** URL VNPAY Sandbox; null khi đã thanh toán xong (mock) */
  payment_url: string | null
  consignment: ConsignmentDetail
}
