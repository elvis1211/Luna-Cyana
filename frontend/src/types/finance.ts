// Kiểu dữ liệu khu Tài chính (Staff nhóm FINANCE: PAYOUT.VIEW / PAYOUT.APPROVE / REPORT.REVENUE.VIEW)
import type { Pagination } from './common'

/**
 * Trạng thái một khoản giải ngân cho người bán:
 * - NOT_ELIGIBLE: chưa đủ điều kiện (chưa đủ 7 ngày sau giao hàng, còn khiếu nại, COD chưa đối soát)
 * - ELIGIBLE: đủ điều kiện, chờ nhân viên tài chính đề xuất (khoản nhỏ thì giải ngân luôn)
 * - PENDING_APPROVAL: đã đề xuất, chờ người duyệt thứ hai (khoản từ ngưỡng duyệt kép)
 * - ON_HOLD: đang giữ do khiếu nại / cần xác minh
 * - RELEASED: đã giải ngân
 */
/** CANCELLED: đơn được hoàn toàn bộ cho người mua (trả hàng), khoản giải ngân bị huỷ */
export type PayoutStatus = 'NOT_ELIGIBLE' | 'PENDING_APPROVAL' | 'ELIGIBLE' | 'ON_HOLD' | 'RELEASED' | 'CANCELLED'

/** Nguồn phát sinh khoản tiền: phiên đấu giá hay bán trực tiếp (mua ngay) */
export type PayoutSource = 'AUCTION' | 'DIRECT_SALE'

/** Một bước trong quy trình duyệt: bước 1 là người đề xuất, bước 2 là người duyệt thứ hai */
export interface ApprovalStep {
  name: string
  /** Chức danh, vd. "Chuyên viên Tài chính" */
  title: string
  at: string
}

export interface PayoutItem {
  payout_id: string
  seller_name: string
  product_name: string
  source: PayoutSource
  /** Giá bán (đã thu từ người mua) */
  gross_amount: number
  /** Tổng phí trừ trước khi giải ngân (hoa hồng sàn + phí hạ tầng) */
  platform_fee: number
  /** Số tiền người bán thực nhận = gross_amount − platform_fee */
  net_amount: number
  status: PayoutStatus
  /** 2 = quy trình 2 bước (đề xuất + duyệt), 1 = một người giải ngân */
  required_approvals: number
  /** Các bước đã hoàn thành theo thứ tự */
  approvals: ApprovalStep[]
  /** Người đang đăng nhập là người đề xuất (người đề xuất không thể là người duyệt) */
  proposed_by_me: boolean
  created_at: string
  /** Thời điểm khoản tiền đủ điều kiện giải ngân; null nếu chưa đủ */
  eligible_at: string | null
}

export type PaymentMethod = 'COD' | 'WALLET'

/** Một tiêu chí bắt buộc trước khi giải ngân */
export interface PayoutCondition {
  key: 'HOLD_PERIOD' | 'NO_DISPUTE' | 'COD_RECONCILED'
  label: string
  detail: string
  met: boolean
}

/** Một món của người bán được tính vào khoản giải ngân */
export interface PayoutLine {
  product_name: string
  /** "Giá chốt phiên" | "Giá Mua ngay" | "Giá niêm yết" */
  price_kind: string
  auction_id: string | null
  quantity: number
  unit_price: number
  /** Số lượng đã hoàn tiền cho người mua (Return), không tính vào giải ngân */
  refunded_quantity: number
  /** (quantity - refunded_quantity) x unit_price */
  amount: number
}

/** Một khoản trừ trước khi trả người bán (hoa hồng đấu giá; hoặc phần % và phí cố định của Mua trên sàn) */
export interface PayoutFee {
  label: string
  amount: number
}

export interface PayoutDetail extends PayoutItem {
  /** Mã đơn hàng của khoản giải ngân */
  order_id?: string
  /** Hàng đã bán được tính vào khoản này */
  lines?: PayoutLine[]
  /** Hoa hồng và các khoản khấu trừ Seller, khớp gross_amount - net_amount */
  fees?: PayoutFee[]
  seller_charges?: number
  seller_charge_details?: { charge_id: number; kind: string; amount: number; order_id: string | null; complaint_id: string | null; settled_at: string | null }[]
  delivered_at: string
  payment_method: PaymentMethod
  conditions: PayoutCondition[]
  /** Hoa hồng sàn (tỷ lệ 0–1 và số tiền) */
  commission_rate: number
  commission: number
  /** Phí hạ tầng cố định */
  infra_fee: number
  /** Tài khoản nhận của người bán, đã che, vd. "TPBank •••• 9284" */
  payee_account: string
  /** Tài khoản trích nợ của sàn */
  debit_account: string
  /** Bút toán hạch toán: từ tài khoản → tới tài khoản */
  ledger: { from: string; to: string }
  /** Phí giao dịch liên ngân hàng (0 = sàn đài thọ) */
  interbank_fee: number
  /** Kỳ giải ngân, vd. "T11/2026" */
  period_label: string
  /** Vượt hạn mức chuẩn hay không */
  over_standard_limit: boolean
  /** Lý do tạm giữ (khi ON_HOLD) */
  hold_reason: string | null
  released_at: string | null
  /** Nhân viên đang giữ task duyệt khoản này (còn lease); me = chính người xem */
  task_holder?: { name: string; me: boolean } | null
}

/** Tab lọc trên màn Giải ngân ("ALL" = tất cả) */
export type PayoutStatusFilter = 'ALL' | Exclude<PayoutStatus, 'NOT_ELIGIBLE'>

export interface PayoutListParams {
  status?: PayoutStatusFilter
  source?: PayoutSource
  /** Tìm theo tên người bán / sản phẩm */
  q?: string
  page?: number
  size?: number
}

export interface PayoutListResponse {
  data: PayoutItem[]
  pagination: Pagination
  /** Số khoản theo từng tab (đã áp dụng bộ lọc nguồn + từ khóa) */
  counts: Record<PayoutStatusFilter, number>
}

/** Đợt đối soát tiền thu hộ (COD) với đối tác vận chuyển */
export type CodBatchStatus = 'MATCHED' | 'RECONCILED' | 'COMPLETED'

export interface CodBatch {
  batch_id: string
  carrier: string
  /** Kỳ đối soát hiển thị, vd. "Tuần 19" */
  period_label: string
  order_count: number
  amount: number
  status: CodBatchStatus
  /** Tỷ lệ khớp số liệu (0–1), chỉ có khi MATCHED */
  match_rate?: number
}

export interface FinanceKpis {
  pending_payout_amount: number
  pending_payout_count: number
  held_amount: number
  held_count: number
  cod_pending_amount: number
  cod_pending_orders: number
  released_month_amount: number
}

export interface FinanceDashboard {
  kpis: FinanceKpis
  /** Các khoản cần đề xuất hoặc phê duyệt sớm nhất */
  priority_payouts: PayoutItem[]
  cod_batches: CodBatch[]
  /** Ngưỡng (đ) từ đó một khoản cần 2 người phê duyệt */
  /** null = Đặc tả v0.7 bỏ duyệt kép */
  dual_approval_threshold: number | null
}

/** Trạng thái một đơn COD: chờ đối soát, lệch tiền (đơn vị vận chuyển chuyển thiếu/thừa), đã đối soát */
export type CodOrderStatus = 'PENDING' | 'MISMATCH' | 'RECONCILED'
/** Tab trên màn Đối soát COD: chưa đối soát (gồm cả lệch tiền) / đã đối soát */
export type CodTab = 'PENDING' | 'RECONCILED'

export interface CodOrder {
  order_id: string
  /** Mã vận đơn của đơn vị vận chuyển — dùng để đối chiếu với bảng kê của hãng */
  tracking_code: string
  carrier: string
  seller_name: string
  delivered_at: string
  /** Tiền thu hộ phải nhận theo đơn */
  cod_amount: number
  /** Tiền đơn vị vận chuyển thực chuyển về */
  received_amount: number
  status: CodOrderStatus
  reconciled_at: string | null
}

export interface CodListParams {
  tab?: CodTab
  /** yyyy-mm-dd, lọc theo ngày giao */
  from?: string
  to?: string
  /** Tìm theo mã vận đơn / người bán */
  q?: string
  page?: number
  size?: number
}

export interface CodListResponse {
  data: CodOrder[]
  pagination: Pagination
  counts: Record<CodTab, number>
}

export interface CodReconcileResult {
  reconciled_count: number
  reconciled_amount: number
}

/** Khiếu nại trả hàng đã được chấp nhận, chờ Finance ghi nhận hoàn tiền */
export interface RefundClaim {
  task?: { task_id: string; status: string; assignee_id: string | null; lease_expires_at: string | null } | null
  claim_id: string
  buyer_name: string
  product_name: string
  /** Phương thức thanh toán gốc, vd. "VNPAY - Thẻ ghi nợ Quốc tế" */
  payment_method_label: string
  /** Giá trị đơn hàng gốc — số tiền hoàn tối đa */
  order_value: number
  /** Số tiền hoàn bộ phận xử lý khiếu nại đề xuất */
  proposed_amount: number
  /** Kết luận khi chấp nhận khiếu nại (gợi ý cho ghi chú) */
  resolution_note: string
  accepted_at: string
  /** v0.8: số lượng trả (đơn Mua trên sàn trả một phần) và nơi nhận hàng trả */
  quantity?: number
  return_to?: 'SELLER' | 'WAREHOUSE'
}

export interface RecordRefundPayload {
  claim_id: string
  amount: number
  note: string
}

export interface RefundRecord {
  refund_id: string
  claim_id: string
  buyer_name: string
  amount: number
  status: 'REFUNDED'
  recorded_at: string
  /** v0.8: phí nền tảng hoàn cho người bán (6% phần trả, hoặc 100% hoa hồng đấu giá) */
  fee_refund?: number
}

/** Doanh thu sàn trong một ngày, chia theo nguồn */
export interface RevenueDay {
  /** yyyy-mm-dd */
  date: string
  direct_fee: number
  auction_commission: number
  consignment_fee: number
  total: number
}

export interface RevenueMetric {
  value: number
  /** Thay đổi so với kỳ trước cùng độ dài (0.184 = +18,4%); null nếu kỳ trước không có dữ liệu */
  change: number | null
}

export interface RevenueReport {
  from: string
  to: string
  total: RevenueMetric
  direct_fee: RevenueMetric
  auction_commission: RevenueMetric
  consignment_fee: RevenueMetric
  /** Theo ngày, tăng dần */
  daily: RevenueDay[]
}

/** Kết luận xác minh: lỗi do cổng thanh toán, hay không phải lỗi cổng (lỗi phía người mua) */
export type GatewayVerdict = 'GATEWAY_ERROR' | 'NOT_GATEWAY_ERROR'
export type GatewayCaseStatus = 'PENDING' | GatewayVerdict

/** Một lần thanh toán thất bại do cổng ghi nhận */
export interface FailedPaymentAttempt {
  attempt_no: number
  at: string
  gateway: string
  /** Mã lỗi kỹ thuật cổng trả về, vd. ERR_GATEWAY_TIMEOUT */
  error_code: string
  amount: number
  reason: string
  /** vnp_ResponseCode của VNPAY (vd. 00, 24, 91, 99); null nếu không nhận được phản hồi */
  response_code?: string | null
  /** Kênh thanh toán, vd. "VNPAY QR", "Thẻ quốc tế", "Chuyển khoản" */
  channel?: string
}

/** Phiên có người thắng chưa thanh toán trong hạn 24 giờ và có giao dịch lỗi cần xác minh */
export interface GatewayCase {
  case_id: string
  product_name: string
  hammer_price: number
  deposit: number
  /** Tên hiển thị đã che của người thắng, vd. "Bidder ***123" */
  winner_alias: string
  /** Hạn thanh toán (đã gồm gia hạn nếu có) */
  deadline_at: string
  status: GatewayCaseStatus
  attempts: FailedPaymentAttempt[]
  decided_by: string | null
  decided_at: string | null
  /** Ghi chú khi xác minh */
  decision_note: string | null
  /** Các trường dưới đây là đề xuất bổ sung cho hồ sơ đối soát; backend có thể chưa trả */
  winner_tier?: string | null
  /** Điểm uy tín 0–100 */
  reputation_score?: number | null
  /** Hạn 24 giờ ban đầu (trước gia hạn) */
  original_deadline_at?: string
  /** Số giờ gia hạn khi xác nhận lỗi cổng (mức đề xuất) */
  extension_hours?: number
  /** Ngân hàng đã trừ / phong toả tiền nhưng hệ thống chưa nhận IPN */
  account_hold?: { amount: number; ipn_status: string } | null
}
