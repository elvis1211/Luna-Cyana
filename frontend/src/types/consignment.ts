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
  /** v0.8: Premium đã được bộ phận đấu giá kiểm tra khớp hồ sơ, đủ điều kiện xếp lịch */
  | 'VERIFIED'
  | 'SCHEDULED'
  | 'UNSOLD'
  /** v0.8: người thắng không thanh toán (Winner bùng), chờ Seller chọn tái đấu giá */
  | 'NOT_COMPLETED'
  /** v0.8: Seller không tái đấu giá, hồ sơ đóng */
  | 'CLOSED'
  | 'WITHDRAWN'
  /** AUCTION Staff từ chối hồ sơ (kèm reject_reason) */
  | 'REJECTED'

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
  /** Đề xuất bổ sung: hoa hồng trên giá gõ búa khi bán thành công (0.08 = 8%), thu sau */
  commission_rate?: number | null
  /** Đề xuất bổ sung: hạn Seller phản hồi đề xuất (vd. 48 giờ kể từ lúc gửi) */
  respond_by?: string | null
}

/** Đơn gửi hàng về kho Luna Cyana (chỉ Premium, BR-CON-04) */
export interface InboundOrder {
  inbound_id: string
  tracking_code: string
  /** ARRIVED = GHN đã giao kiện tới kho, chờ kho mở kiện và kiểm tra */
  status: 'CREATED' | 'IN_TRANSIT' | 'ARRIVED' | 'RECEIVED' | 'DISCREPANCY'
  received_at: string | null
  discrepancy_report: string | null
  /** Các trường dưới đây là đề xuất bổ sung cho trang theo dõi; backend có thể chưa trả */
  created_at?: string
  insured_value?: number | null
  sender?: { name: string; address: string; phone_masked: string } | null
  warehouse?: { name: string; address: string } | null
  /** Nhật ký vận hành mới nhất trước */
  events?: InboundEvent[]
  discrepancy?: InboundDiscrepancy | null
}

export interface InboundEvent {
  at: string
  title: string
  detail: string
  tone: 'info' | 'ok' | 'bad'
}

export type DiscrepancyDecision = 'ACCEPT' | 'DISPUTE'

/** Biên bản sai lệch khi kho mở niêm phong (BR-CON-04) */
export interface InboundDiscrepancy {
  reported_at: string
  inspector: string
  photos: string[]
  seller_response: DiscrepancyDecision | null
  response_note: string | null
  responded_at: string | null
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
  /** Lý do bộ phận đấu giá từ chối hồ sơ (status REJECTED) */
  reject_reason?: string | null
  /** Lý do Seller yêu cầu xem lại gần nhất */
  revision_reason: string | null
  fee_paid_at: string | null
  /** Phí được hoàn / bị giữ khi Seller rút sau khi đã trả phí (Online: giữ 20%, hoàn 80%) */
  fee_refund_amount?: number | null
  fee_retained_amount?: number | null
  fee_refunded_at?: string | null
  /** Backend tính sẵn: có rút được không, rút thì giữ/hoàn bao nhiêu */
  withdraw_policy?: WithdrawPolicy
  inbound: InboundOrder | null
  /** Phiên đã lên lịch (khi SCHEDULED) */
  auction_id: string | null
  auction_start_at: string | null
  /** Đề xuất bổ sung: kết quả phiên gần nhất (khi UNSOLD) */
  last_auction?: LastAuctionResult | null
  /** Đề xuất bổ sung: yêu cầu đấu giá lại đã gửi, chờ AUCTION xếp lịch */
  relist_request?: RelistRequest | null
  // ---- v0.8 (đợt 6) ----
  /** Chính sách tái đấu giá / không tái đấu giá sau UNSOLD hoặc Winner bùng */
  relist_policy?: RelistPolicy | null
  relist_count?: number
  /** Kết luận kiểm tra hàng Premium của bộ phận đấu giá */
  premium_check?: { decision: 'MATCH' | 'ADJUST' | 'WITHDRAW' | 'REJECT'; note: string | null; at: string } | null
  /** Phiếu trả hàng về Seller (Premium rút / bị từ chối / không tái đấu giá) */
  return_shipment?: ConsignmentReturnShipment | null
}

export interface RelistPolicy {
  /** Còn quyền lợi một lần: tái đấu giá miễn phí (hoặc hoàn phí nếu không tái đấu giá) */
  free_relist: boolean
  /** Phí tái đấu giá lần này (0 nếu còn quyền lợi) */
  relist_fee: number
  /** Số tiền hoàn nếu chọn không tái đấu giá (0 nếu đã dùng quyền lợi) */
  decline_refund: number
  /** Premium: không tái đấu giá thì hàng được trả về (Seller chịu ship) */
  decline_returns_goods: boolean
  /** Chưa gửi yêu cầu tái đấu giá */
  awaiting_decision: boolean
}

export interface WithdrawPolicy {
  allowed: boolean
  /** true khi rút sau khi đã trả phí (Online, chưa xếp lịch) */
  after_fee_paid: boolean
  /** Tỷ lệ phí giữ lại khi rút sau khi trả phí, ví dụ 0.2 */
  retain_rate: number
  retained_amount: number | null
  refund_amount: number | null
}

export interface LastAuctionResult {
  title: string
  ended_at: string
  starting_price: number
  reserve_price: number
  /** null = không có lượt đặt giá */
  highest_bid: number | null
  bid_count: number
  bidder_count: number
  /** Reserve bộ phận đấu giá khuyến nghị cho phiên sau; null khi chưa có */
  recommended_reserve: number | null
  recommended_note: string | null
}

export type RelistReserveOption = 'KEEP' | 'RECOMMENDED' | 'CUSTOM'
export type RelistSchedule = 'NEXT_FIT' | 'WEEKEND_EVENING' | 'THEMED'

export interface RelistInput {
  reserve_option: RelistReserveOption
  /** Reserve mong muốn cho phiên sau (đ) */
  reserve_price: number
  schedule_preference: RelistSchedule
  note: string | null
}

export interface RelistRequest extends RelistInput {
  submitted_at: string
  /** Lần này dùng quyền đấu giá lại miễn phí (rút yêu cầu thì được trả lại quyền) */
  free_relist?: boolean
  /** Phí ký gửi đã trừ ví cho lần này (rút yêu cầu thì được hoàn) */
  relist_fee?: number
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

// ── Trả hàng ký gửi về người bán ──

/** PENDING kho chuẩn bị · HANDED_OVER đã giao GHN · DELIVERED GHN đã giao tới người bán · RECEIVED người bán xác nhận đã nhận */
export type ConsignmentReturnStatus = 'PENDING' | 'HANDED_OVER' | 'DELIVERED' | 'RECEIVED'

export interface ConsignmentReturnShipment {
  return_id?: string
  reason: string
  status: ConsignmentReturnStatus
  shipping_paid_by: string
  tracking_code: string | null
  created_at?: string
  handed_over_at: string | null
  delivered_at?: string | null
  received_at?: string | null
}

/** GET /seller/consignments/{id}/return */
export interface ConsignmentReturnDetail extends ConsignmentReturnShipment {
  return_id: string
  created_at: string
  consignment_id: string
  product_name: string
  cover_url: string | null
  service_type: string
  carrier: string
  from_warehouse: string | null
  to_address: { receiver_name: string; receiver_phone: string; line: string } | null
}
