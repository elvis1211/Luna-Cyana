// Dashboard điều hành đấu giá cho Staff nhóm AUCTION (định giá ký gửi, thiết lập & giám sát phiên)

export type AuctionOpsRange = 'TODAY' | 'LAST_7_DAYS'

/** Nhãn nổi bật của một phiên đang chạy */
export type LiveSessionFlag = 'EARLY_END' | 'EXCLUSIVE'

export interface AuctionOpsKpis {
  live_sessions: number
  live_bids: number
  /** Tổng giá mở của các phiên đang chạy (VND) */
  live_opening_value: number
  /** Nhịp đặt giá trong các phiên đang chạy */
  live_activity: 'ACTIVE' | 'CALM' | null
  pending_consignments: number | null
  vip_priority: number | null
  vip_tier: string | null
  upcoming_24h: number
  /** Ghi chú trạng thái chuẩn bị các phiên sắp mở */
  upcoming_note: string | null
  /** Tỷ lệ gõ búa thành công (0–1) */
  hammer_rate: number | null
  /** Chênh lệch so với kỳ trước (điểm %, 0.042 = +4,2%) */
  hammer_rate_delta: number | null
}

export interface LiveSession {
  auction_id: string
  title: string
  image_url: string
  category: string
  bid_count: number
  current_price: number
  ends_at: string
  flag: LiveSessionFlag | null
  /** Phiên cần ưu tiên giám sát */
  priority: boolean | null
  /** Bí danh người đang dẫn đầu (không lộ danh tính) */
  leader_alias?: string
  leader_tier?: string
  bid_increment?: number
  deposit?: number
  verified_by?: string
  bids_per_minute?: number
}

export interface UrgentAppraisal {
  consignment_id: string
  title: string
  image_url: string
  owner_name: string
  owner_tier?: string
  estimate_low: number
  estimate_high: number
  submitted_at: string
  /** Hồ sơ được ưu tiên (VIP) — nút "Duyệt giá" nổi bật */
  vip: boolean
}

export interface BidAnomaly {
  auction_id: string
  title: string
  /** Mức tăng so với giá liền trước trong phiên (0.9 = +90%) */
  spike_ratio: number
  price_from: number
  price_to: number
  /** Thời điểm đặt lượt bid bị gắn cờ */
  bid_at?: string
  bidder_alias: string
  bidder_note: string
  /** Tài khoản trả giá mới tạo (dấu hiệu đặt giá ảo) */
  new_account?: boolean
  status: 'OPEN'
}

/** Ngưỡng backend đang dùng để gắn cờ bước giá bất thường */
export interface BidAnomalyRule {
  /** Mức tăng tối thiểu so với giá liền trước (0.5 = +50%) */
  spike_ratio: number
  lookback_hours: number
  new_account_hours: number
}

export interface AuctionOpsDashboard {
  generated_at: string
  kpis: AuctionOpsKpis
  live_total: number
  live_sessions: LiveSession[]
  categories: string[]
  appraisal_total: number | null
  urgent_appraisals: UrgentAppraisal[] | null
  /** Cảnh báo nặng nhất (null: không có) */
  anomaly: BidAnomaly | null
  /** Tối đa vài cảnh báo, nặng nhất trước */
  anomalies?: BidAnomaly[]
  anomaly_total?: number
  anomaly_rule?: BidAnomalyRule | null
  /** Thời gian tự gia hạn khi có giá ở những giây cuối */
  anti_snipe: { window_seconds: number; extend_minutes: number } | null
  guard_engine: { name: string; healthy: boolean; socket_latency_ms: number } | null
  unavailable_fields?: string[]
}

// ---------------------------------------------------------------------------
// Hàng đợi ký gửi (queue AUCTION, task_type CONSIGNMENT_REQUEST)
// ---------------------------------------------------------------------------

export type ConsignmentTaskStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE'
export type ConsignmentQueueTab = 'ALL' | ConsignmentTaskStatus
export type ConsignmentQueueSort = 'PRIORITY' | 'OLDEST' | 'NEWEST' | 'PRICE_DESC'
export type OwnerTier = 'VIP_DIAMOND' | 'VIP_GOLD' | 'TRUSTED' | 'COLLECTOR'

export interface ConsignmentQueueItem {
  task_id: string
  consignment_id: string
  title: string
  category: string
  /** Mô tả ngắn: niên đại, kích thước, giấy tờ… */
  note: string
  image_url: string
  owner_name: string
  owner_tier: OwnerTier | null
  /** Giá khởi điểm người ký gửi đề xuất (VND) */
  proposed_price: number
  /** Phí bảo hiểm tạm trong thời gian lưu kho (VND) */
  insured_value: number
  status: ConsignmentTaskStatus
  /** Người đang/đã xử lý; null khi task còn OPEN */
  assignee: { user_id: number | string; full_name: string } | null
  created_at: string
  claimed_at: string | null
  /** Hàng AUCTION hiện không có lease (spec v0.6) nên thường là null */
  lease_expires_at: string | null
}

export interface ConsignmentQueueSummary {
  open: number
  /** Hồ sơ mới vào hàng trong hôm nay */
  open_new_today: number
  in_progress: number
  /** Số chuyên viên đang giữ hồ sơ */
  appraisers: number
  done_today: number
  /** Tỷ lệ hồ sơ duyệt đúng SLA hôm nay (0–1) */
  sla_rate: number
  /** Tổng giá đề xuất của các hồ sơ chưa xong (VND) */
  estimated_floor_value: number
  /** Chỉ tiêu giá trị của đợt hiện tại (VND) */
  batch_target_value: number
  batch_label: string
}

export interface ConsignmentQueueParams {
  tab: ConsignmentQueueTab
  q?: string
  category?: string
  sort: ConsignmentQueueSort
  page: number
  size: number
}

export interface ConsignmentQueueResponse {
  synced_at: string
  summary: ConsignmentQueueSummary
  counts: Record<ConsignmentQueueTab, number>
  categories: string[]
  /** Hồ sơ OPEN cũ nhất theo thứ tự ưu tiên — sẽ được giao khi bấm "Nhận việc tiếp theo" */
  next_up: Pick<ConsignmentQueueItem, 'task_id' | 'title'> | null
  /** Các hồ sơ người gọi đang giữ */
  mine: ConsignmentQueueItem[]
  data: ConsignmentQueueItem[]
  pagination: { page: number; size: number; total_items: number; total_pages: number }
}

// ---------------------------------------------------------------------------
// Xét duyệt & đề xuất giá một hồ sơ ký gửi
// ---------------------------------------------------------------------------

export type AppraisalOutcome = 'PROPOSED' | 'REJECTED'

export interface AppraisalImage {
  url: string
  caption: string
}

export interface UpcomingSession {
  session_id: string
  name: string
  starts_at: string
}

/** Thông số giá Staff đề xuất (VND) */
export interface PricingProposal {
  opening_bid: number
  estimate_low: number
  estimate_high: number
  reserve_price: number
  bid_increment: number
  /** Giá Mua ngay (tuỳ chọn, v0.8 mục 5.3): phải cao hơn Reserve; null = không có */
  buy_now_price?: number | null
  /** Tuỳ chọn: AUCTION xếp lịch sau khi Seller đồng ý và trả phí (Premium: sau khi kiểm tra hàng) */
  session_id: string
  appraisal_note: string
}

/** Quy tắc giá backend trả kèm hồ sơ thẩm định (v0.8 mục 5.3, 6.2) */
export interface PricingRules {
  min_starting_price: number
  /** Bước giá tối thiểu theo % giá khởi điểm (5) */
  min_increment_percent: number
  service_type: 'ONLINE' | 'PREMIUM'
  /** Bậc phí ký gửi đang áp dụng cho loại dịch vụ của hồ sơ: [min_value, max_value) */
  fee_tiers: { code: string; name: string; min_value: number; max_value: number | null; fee: number }[]
}

export interface ConsignmentAppraisal {
  consignment_id: string
  task_id: string
  task_status: ConsignmentTaskStatus
  assignee: { user_id: number | string; full_name: string } | null
  claimed_at: string | null
  lease_expires_at: string | null
  title: string
  category: string
  origin: string
  era: string
  /** Kích thước đo được khi nhập kho */
  dimensions: string | null
  certificate: { issuer: string; url: string | null } | null
  /** Đã đối soát với cơ sở dữ liệu cổ vật quốc gia */
  verified_registry: boolean
  images: AppraisalImage[]
  analysis: { title: string; summary: string } | null
  owner: {
    name: string
    tier: OwnerTier | null
    /** Trường cũ (v0.7), v0.8 không có ký quỹ bảo chứng; không hiển thị */
    escrow_active?: boolean
    items_sold: number
  }
  /** Giá chủ hàng kỳ vọng chốt */
  seller_target: number
  /** Giá bảo lưu tối thiểu chủ hàng cam kết — không bán dưới mức này */
  seller_reserve: number
  /** Tỷ lệ tiền đặt trước người tham gia phải nộp, tính trên giá khởi điểm */
  deposit_rate: number
  /** Gợi ý giá của hệ thống để Staff tham khảo */
  suggestion: Omit<PricingProposal, 'session_id' | 'appraisal_note' | 'buy_now_price'>
  /** v0.8: có ở backend mới; Mock API cũ không trả */
  pricing_rules?: PricingRules
  sessions: UpcomingSession[]
  /** Giá gõ búa các lô cùng dòng theo quý (VND) */
  price_history: { label: string; value: number; forecast?: boolean }[]
  price_history_label: string
  /** Kết quả đã chốt (khi task DONE) */
  outcome: { type: AppraisalOutcome; at: string; proposal: PricingProposal | null; note: string | null } | null
}

// ---------------------------------------------------------------------------
// Giám sát trực tiếp & can thiệp phiên đang chạy
// ---------------------------------------------------------------------------

export type MonitorStatus = 'LIVE' | 'PAUSED' | 'CANCELLED' | 'ENDED' | 'UNSOLD' | 'SCHEDULED'
export type MonitorBidStatus = 'LEADING' | 'OUTBID' | 'RETRACTED'

export interface MonitorBid {
  bid_id: string
  at: string
  /** Bí danh hiển thị trên sàn, vd. "VIP-9912" */
  bidder_alias: string
  /** Kênh đặt giá: ứng dụng, web, đặt tự động, tại sàn… */
  channel: string
  amount: number
  status: MonitorBidStatus
}

export interface MonitorBidder {
  alias: string
  vip: boolean
  suspended: boolean
}

export interface UpcomingLot {
  lot_no: number
  title: string
  image_url: string
  opening_bid: number
}

export interface AuctionMonitor {
  auction_id: string
  session_name: string
  venue: string
  status: MonitorStatus
  /** Lý do khi phiên đang tạm dừng / đã hủy */
  status_reason: string | null
  verified_bidders: number
  engine_latency_ms: number
  /** Nhật ký kiểm toán đang được ký số */
  ledger_signed: boolean
  lot: {
    lot_no: number
    title: string
    brand_line: string
    description: string
    image_url: string
    opening_bid: number
    current_price: number
    bid_increment: number
    ends_at: string
    /** Ký quỹ bảo chứng của người dẫn đầu */
    leader_deposit: number | null
    /** Người dẫn đầu (chỉ hiện tên đã che) */
    leader_display_name: string | null
  }
  bids: MonitorBid[]
  bidders: MonitorBidder[]
  upcoming: UpcomingLot[]
  /** Thời điểm sinh dữ liệu, dùng tính "tiếng búa" theo thời gian không có giá mới */
  server_time: string
}

export type CancelReasonCode = 'PAYMENT_GATEWAY_DOWN' | 'PROVENANCE_DISPUTE' | 'TECHNICAL_FAILURE' | 'LEGAL_ORDER' | 'OTHER'

// ---------------------------------------------------------------------------
// Cấu hình & lên lịch phiên đấu giá mới
// ---------------------------------------------------------------------------

/** Hiện vật đã duyệt giá, sẵn sàng gán vào phiên */
export interface EligibleLot {
  consignment_id: string
  title: string
  image_url: string
  category: string
  /** Giấy tờ / chứng nhận kèm theo */
  note: string
  opening_bid: number
  reserve_price: number
  estimate_low: number
  estimate_high: number
  /** Bước giá cố định của lô (VND), lấy từ báo giá đã được Seller đồng ý, ≥ 5% Starting (v0.8 mục 6.2) */
  bid_increment: number
  bid_increment_percent?: number
  /** Cọc = 10% Starting, làm tròn lên 10.000đ (v0.8 mục 6.3) */
  deposit: number
  buy_now_price?: number | null
  /** Đồng nghiệp đang giữ task của lô (còn lease): chỉ người đó lên lịch được */
  held_by?: string | null
}

export interface SessionDraft {
  name: string
  categories: string[]
  foreword: string
  starts_at: string
  ends_at: string
  anti_snipe: { enabled: boolean; window_seconds: number; extend_minutes: number; max_extensions: number }
  /** Tỷ lệ cọc trên Starting, cố định 10% (v0.8 mục 6.3), chỉ hiển thị */
  deposit_rate: number
  /** Danh sách lô theo thứ tự gõ búa */
  lot_ids: string[]
}

export interface SessionSetup {
  /** Bản nháp đang lưu (nếu có) */
  draft: SessionDraft | null
  draft_id: string | null
  saved_at: string | null
  defaults: SessionDraft
  categories: string[]
  eligible_lots: EligibleLot[]
  deposit_rate_options: number[]
  /** Có khi mở sửa một phiên đã lên lịch (?session=): draft là thông tin của chính phiên đó */
  editing?: SessionEditing | null
}

export interface SessionEditing {
  session_id: string
  status: SessionStatus
  /** false khi phiên đã khóa (mở trong 24 giờ) hoặc đã bắt đầu */
  editable: boolean
  /** Có người đặt cọc thì không đổi giờ và không gỡ lô có cọc */
  registered_bidders: number
}

export interface SessionSaveResult {
  draft_id: string
  saved_at: string
  status: 'DRAFT' | 'SCHEDULED'
  session_id: string | null
}

// ---------------------------------------------------------------------------
// Danh sách phiên đấu giá
// ---------------------------------------------------------------------------

/** LIVE: đang diễn ra · LOCKED: đã chốt danh mục, sắp mở · PREPARING: đang chuẩn bị · CLOSED: đã đóng, đang đối soát · SETTLED: hoàn tất */
export type SessionStatus = 'LIVE' | 'LOCKED' | 'PREPARING' | 'CLOSED' | 'SETTLED' | 'DRAFT'
/** DRAFT: bản nháp chưa công khai, chỉ người soạn thấy */
export type SessionTab = 'ALL' | 'LIVE' | 'UPCOMING' | 'ENDED' | 'DRAFT'
export type SessionKind = 'REGULAR' | 'SPECIAL'
export type SessionSort = 'RECENT' | 'VALUE_DESC'

export interface SessionListItem {
  session_id: string
  name: string
  host_name: string
  kind: SessionKind
  category_label: string
  lot_count: number
  /** Số lô đã bán (khi đã đóng) */
  lots_sold: number | null
  starts_at: string
  ends_at: string
  status: SessionStatus
  total_opening: number
  /** Tổng giá búa (khi đã đóng) */
  hammer_total: number | null
  /** Ghi chú vận hành ngắn: nhịp bid, số người đã cọc, việc còn thiếu… */
  ops_note: string
  /** Lô đang gõ búa (khi LIVE) — dùng để mở màn giám sát */
  live_lot: { auction_id: string; lot_no: number; title: string; image_url: string; current_price: number; ends_at: string } | null
  registered_bidders: number
}

export interface SessionListParams {
  tab: SessionTab
  q?: string
  status?: SessionStatus
  kind?: SessionKind
  sort: SessionSort
  page: number
  size: number
}

export interface SessionListResponse {
  kpis: {
    live_now: number
    sessions_today: number
    lots_waiting_week: number
    appraisal_complete_rate: number
    opening_total: number
    opening_growth: number
    hammer_rate: number
    hammer_target: number
  }
  month_label: string
  month_expected_revenue: number
  counts: Record<SessionTab, number>
  data: SessionListItem[]
  pagination: { page: number; size: number; total_items: number; total_pages: number }
}
