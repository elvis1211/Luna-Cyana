// Kiểu dữ liệu khu Chăm sóc khách hàng (Staff nhóm SUPPORT): khiếu nại trả hàng & hoàn tiền

/** Lý do khiếu nại người mua chọn khi gửi yêu cầu */
export type ComplaintReason = 'DEFECTIVE' | 'DAMAGED' | 'NOT_AS_DESCRIBED' | 'MISSING_PARTS'

/**
 * Trạng thái khiếu nại:
 * NEW — chờ CSKH tiếp nhận · AWAITING_RETURN — đã chấp nhận, chờ hàng gửi về kho
 * REJECTED — từ chối (không đủ điều kiện đổi trả) · REFUNDED — đã hoàn tất hoàn tiền
 * CLOSED — tự đóng vì người mua không gửi trả trong hạn (v0.8 mục 7.2)
 */
export type ComplaintStatus = 'NEW' | 'AWAITING_RETURN' | 'REJECTED' | 'REFUNDED' | 'CLOSED'

/** Task SUPPORT_REQUEST của khiếu nại: CSKH phải nhận task mới ra quyết định được */
export interface ComplaintTask {
  lease_expires_at?: string | null
  task_id: string
  status: 'OPEN' | 'IN_PROGRESS' | string
  assignee_id: string | null
  assignee_name: string | null
}

export interface Complaint {
  complaint_id: string
  /** Sản phẩm bị khiếu nại (Mua trên sàn hoặc đấu giá) */
  product_name: string
  /** Nguồn mua của đơn (backend mới) */
  source_type?: 'AUCTION' | 'DIRECT_SALE'
  /** Task đang mở; null khi đã xử lý xong */
  task?: ComplaintTask | null
  reason: ComplaintReason
  buyer_name: string
  status: ComplaintStatus
  /** Thời điểm người mua gửi khiếu nại */
  created_at: string
  /** Thời điểm chuyển sang trạng thái hiện tại (chấp nhận / từ chối / hoàn tiền) */
  updated_at: string
}

export interface SupportDashboard {
  kpis: {
    /** Yêu cầu chờ tiếp nhận */
    new_count: number
    /** Kiện đang gửi về kho sau khi chấp nhận khiếu nại */
    awaiting_return_count: number
    /** Khiếu nại bị từ chối do không đủ điều kiện đổi trả */
    rejected_count: number
    /** Khiếu nại đã hoàn tất hoàn tiền trong hôm nay (giờ Việt Nam) */
    refunded_today_count: number
  }
  /** 6 yêu cầu mới tiếp nhận gần nhất trong danh sách chờ */
  latest: Complaint[]
}

export interface ComplaintListParams {
  status?: ComplaintStatus
  /** Từ khóa theo tên sản phẩm hoặc người mua */
  q?: string
}

export interface ComplaintListResponse {
  data: Complaint[]
  /** Số khiếu nại theo từng trạng thái (đã áp dụng từ khóa), dùng cho số đếm trên tab */
  counts: Record<ComplaintStatus, number>
}

export interface ComplaintEvidence {
  name: string
  url: string
  type: 'IMAGE' | 'VIDEO'
  caption: string
}

export interface ReturnShipmentEvent {
  at: string
  title: string
  detail: string
  done: boolean
}

/** Vận đơn GHN gửi hàng hoàn về kho (tạo khi CSKH chấp thuận) */
export interface ReturnShipment {
  carrier: 'GHN'
  /** Mã vận đơn của GHN, dùng để tra cứu với đối tác */
  tracking_code: string
  status_label: string
  eta: string
  events: ReturnShipmentEvent[]
}

export interface ComplaintDecision {
  verdict: 'ACCEPTED' | 'REJECTED'
  by: string
  at: string
  note: string
}

/** Sản phẩm người mua đã mua: bản chụp lúc đặt trên đơn (ảnh, mô tả, tình trạng…), để CSKH đối chiếu minh chứng */
export interface ComplaintListing {
  /** false: đơn cũ chưa lưu bản chụp, đang dùng ảnh hiện tại của sản phẩm */
  from_snapshot: boolean
  product_name: string
  description: string | null
  condition: string | null
  brand: string | null
  serial_number: string | null
  unit_price: number
  images: string[]
  source_type: 'AUCTION' | 'DIRECT_SALE' | string
  auction_id: string | null
  ordered_at: string | null
  /** Hàng đấu giá Premium: ảnh kho Luna Cyana chụp lúc nhận hàng */
  warehouse_photos: string[]
}

/** GET /staff/complaints/{id} (đề xuất) */
export interface ComplaintDetail extends Complaint {
  /** Independent task for GHN compensation decisions; never reuse the return review task. */
  ghn_task?: ComplaintTask | null
  /** Sản phẩm người mua đã mua (backend mới) */
  listing?: ComplaintListing | null
  /** Vận đơn hoàn GHN hệ thống tạo khi chấp thuận (backend mới) */
  return_waybill?: { carrier: string; code: string; destination: string } | null
  buyer_tier: string | null
  /** Lời trình bày của người mua */
  statement: string
  defect_label: string
  seal_intact: boolean
  channel: string
  delivered_at: string
  /** Hết hạn cửa sổ khiếu nại 7 ngày kể từ lúc nhận hàng */
  window_ends_at: string
  evidence: ComplaintEvidence[]
  decision: ComplaintDecision | null
  shipment: ReturnShipment | null
  refund: { posted?: boolean; recorded_at?: string | null; hammer_price: number; shipping_fee: number; storage_fee: number; total: number; method: string; quantity?: number; whole_order?: boolean; fee_refund?: number }
  // ---- v0.8 (đợt 8): có ở backend mới, tuỳ chọn để Mock API cũ vẫn hợp lệ ----
  quantity?: number
  seller_name?: string | null
  seller_response?: SellerResponse | null
  /** Hàng Mua trên sàn trả về người bán; hàng đấu giá trả về kho Luna Cyana */
  return_to?: 'SELLER' | 'WAREHOUSE'
  damage_cause?: DamageCause | null
  return_shipping_payer?: 'SELLER' | 'GHN' | null
  return_shipping_fee?: number
  ship_back_by?: string | null
  shipped_back_at?: string | null
  ship_back_tracking?: string | null
  returned_at?: string | null
  return_condition_ok?: boolean | null
  return_received_note?: string | null
  closed_at?: string | null
  ghn_claim?: GhnClaim | null
}

/** Phân loại hư hỏng (mục 7.3): TRANSPORT = hư do vận chuyển (GHN chịu), ORIGINAL = hàng lỗi từ đầu */
export type DamageCause = 'TRANSPORT' | 'ORIGINAL'

export interface SellerResponse {
  statement: string
  at: string
  evidence: { name: string; url: string; type: string }[]
}

export type GhnClaimStatus = 'FILED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'PAID'

export interface GhnClaim {
  status: GhnClaimStatus
  code: string | null
  amount: number | null
  note: string | null
  updated_at: string | null
  compensated_to_seller_at: string | null
}
