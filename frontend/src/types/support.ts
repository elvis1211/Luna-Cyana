// Kiểu dữ liệu khu Chăm sóc khách hàng (Staff nhóm SUPPORT): khiếu nại trả hàng & hoàn tiền

/** Lý do khiếu nại người mua chọn khi gửi yêu cầu */
export type ComplaintReason = 'DEFECTIVE' | 'DAMAGED' | 'NOT_AS_DESCRIBED' | 'MISSING_PARTS'

/**
 * Trạng thái khiếu nại:
 * NEW — chờ CSKH tiếp nhận · AWAITING_RETURN — đã chấp nhận, chờ hàng gửi về kho
 * REJECTED — từ chối (không đủ điều kiện đổi trả) · REFUNDED — đã hoàn tất hoàn tiền
 */
export type ComplaintStatus = 'NEW' | 'AWAITING_RETURN' | 'REJECTED' | 'REFUNDED'

export interface Complaint {
  complaint_id: string
  /** Sản phẩm đấu giá bị khiếu nại */
  product_name: string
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

/** GET /staff/complaints/{id} (đề xuất) */
export interface ComplaintDetail extends Complaint {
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
  refund: { hammer_price: number; shipping_fee: number; storage_fee: number; total: number; method: string }
}
