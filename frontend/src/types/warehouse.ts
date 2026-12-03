// Dashboard kho của Staff nhóm OPERATIONS (quyền INBOUND.* / OUTBOUND.*)

export interface WarehouseShift {
  warehouse_name: string
  shift_name: string
  synced_at: string
}

export interface WarehouseKpis {
  inbound_waiting: number
  inbound_vip: number
  inbound_returns: number
  stored_items: number
  insured_value: number
  outbound_waiting: number
  outbound_note: string
  /** Việc kho hoàn tất từ 0 giờ hôm nay (tổng của done_today_breakdown) */
  done_today: number
  done_today_breakdown?: {
    inbound_received: number
    outbound_handed_over: number
    buyer_returns_checked: number
    consignment_returns_handed_over: number
  }
  daily_target: number
}

/** Mức độ của kiện cần xử lý: VIP được ưu tiên, ISSUE là kiện có sai lệch/bị từ chối */
export type PackagePriority = 'VIP' | 'NORMAL' | 'ISSUE'

export interface PendingPackage {
  /** Mã kiện: chỉ dùng làm key và để tra cứu, không hiển thị làm nhãn */
  package_id: string
  item_name: string
  item_detail: string
  image_url: string | null
  owner_name: string
  owner_note: string
  priority: PackagePriority
}

export type HandoverStatus = 'ARRIVING' | 'WAITING_OTP' | 'DONE'

export interface HandoverRun {
  run_id: string
  carrier: string
  time: string
  detail: string
  package_count: number
  vip: boolean
  status: HandoverStatus
  note: string
}

export interface VaultZone {
  zone_id: string
  name: string
  icon: string
  temperature: number
  target_min: number
  target_max: number
  humidity: number
}

export interface WarehouseDashboard {
  shift: WarehouseShift
  kpis: WarehouseKpis
  pending: PendingPackage[]
  pending_total: number
  handovers: HandoverRun[]
  vault: { zones: VaultZone[]; inert_gas_ok: boolean; inert_gas_stability: number }
  rfid: { device: string; gate: string; battery: number; ready: boolean }
}

// ── Đơn gửi kho (inbound consignment) ──

/** ISSUE: đã báo cáo sai lệch / vỡ hỏng khi tiếp nhận, chờ xử lý */
export type InboundStatus = 'IN_TRANSIT' | 'ARRIVED' | 'RECEIVED' | 'ISSUE'
export type InboundMethod = 'CARRIER' | 'DROP_OFF'
export type InboundRange = 'TODAY' | '7D' | '30D' | 'ALL'

export interface InboundOrder {
  /** Mã đơn: chỉ dùng làm key/URL và để tra cứu, không hiển thị làm nhãn */
  order_id: string
  created_at: string
  item_name: string
  item_detail: string
  image_url: string | null
  sender_name: string
  /** Đã che bớt số; null khi Seller chưa khai số điện thoại */
  sender_phone: string | null
  sender_note: string
  method: InboundMethod
  /** Mã vận đơn của hãng vận chuyển (khi gửi qua GHN) */
  tracking_code: string | null
  method_note: string
  estimated_value: number
  /** Yêu cầu bảo quản: bảo hiểm, hàng dễ vỡ, két sắt… */
  handling_note: string
  status: InboundStatus
  status_note: string
}

export interface InboundListParams {
  status?: InboundStatus
  q?: string
  method?: InboundMethod
  range?: InboundRange
  page: number
  size: number
}

export interface InboundListResponse {
  data: InboundOrder[]
  pagination: import('./common').Pagination
  counts: Record<InboundStatus | 'ALL', number>
  summary: { pending_items: number; pending_value: number; hub_name: string; synced_at: string }
}

// ── Tiếp nhận một kiện (Nhận hàng) ──

export interface StorageLocation {
  location_id: string
  name: string
  description: string
  free_slots: number
  total_slots: number
  vip_priority: boolean
}

/** 4 góc ảnh bắt buộc khi khui kiện */
export type ReceivePhotoSlot = 'FRONT' | 'SEAL' | 'BACK' | 'ITEM'

export type InboundIssueType = 'DAMAGED' | 'SEAL_BROKEN' | 'WEIGHT_MISMATCH' | 'OTHER'

export interface InboundReceiveDetail {
  order: InboundOrder
  /** null (hoặc 0) = đơn chưa có khối lượng khai báo: Operations ghi theo số cân, không so khớp */
  declared_weight_kg: number | null
  /** Số seal in trên tem niêm phong của người gửi */
  seal_code: string
  sender_tier: string | null
  station_name: string
  /** Sai số cho phép của bàn cân (kg) */
  weight_tolerance_kg: number
  locations: StorageLocation[]
  receipt: { location_name: string; received_at: string; received_by: string; note: string } | null
  issue: { type: InboundIssueType; reason: string; reported_at: string; reported_by: string } | null
}

export interface InboundReceivePayload {
  measured_weight_kg: number
  box_intact: boolean
  seal_intact: boolean
  /** v0.8 mục 5.4: không bắt buộc nhập vị trí kho */
  location_id?: string
  note: string
  photos: Record<ReceivePhotoSlot, File>
  /** Checklist 4 mục (v0.8 mục 5.4): tick mục nào thì bắt buộc ghi chú, hồ sơ chuyển sai khác */
  checklist?: Partial<Record<ReceiveChecklistItem, boolean>>
}

export type ReceiveChecklistItem = 'wrong_product' | 'missing_accessories' | 'undisclosed_damage' | 'suspected_counterfeit'

export interface InboundIssuePayload {
  type: InboundIssueType
  reason: string
  measured_weight_kg: number | null
}

// ── Xuất kho & Bàn giao vận chuyển (outbound) ──

/** PACKING: đang đóng gói & kẹp chì · READY: đã niêm phong, chờ bàn giao · HANDED_OVER: đã ký biên bản bàn giao */
export type OutboundStatus = 'PACKING' | 'READY' | 'HANDED_OVER'
export type OutboundCarrier = 'GHN' | 'BLUEMOON_SECURE'

export interface OutboundOrder {
  /** Mã phiếu xuất: chỉ dùng làm key/API và để tra cứu, không hiển thị làm nhãn */
  order_id: string
  packed_at: string
  item_name: string
  image_url: string | null
  recipient_name: string
  recipient_address: string
  /** Số điện thoại đã che bớt (chỉ hiện 4 số đầu và 3 số cuối) */
  recipient_phone_masked: string
  insured_value: number
  package_note: string
  carrier: OutboundCarrier
  carrier_note: string
  /** Mã vận đơn, có sau khi bàn giao cho hãng */
  tracking_code: string | null
  /** Số seal in trên kẹp chì niêm phong — nhân viên phải đối chiếu với seal thật */
  seal_code: string | null
  seal_verified: boolean
  status: OutboundStatus
  handed_over_at: string | null
  /** GHN đã giao thành công (sự kiện demo hoặc GHN thật): đơn chuyển DELIVERED */
  delivered?: boolean
  delivered_at?: string | null
}

export interface OutboundListParams {
  status?: OutboundStatus
  carrier?: OutboundCarrier
  q?: string
  page: number
  size: number
}

export interface OutboundTruck {
  carrier: OutboundCarrier
  eta_minutes: number
  plate: string
  driver: string
}

export interface OutboundListResponse {
  data: OutboundOrder[]
  pagination: import('./common').Pagination
  counts: Record<OutboundStatus | 'ALL', number>
  summary: {
    warehouse_name: string
    line_name: string
    carrier_connected: boolean
    ready_count: number
    seal_ok_percent: number
    packing_count: number
    trucks: OutboundTruck[]
    synced_at: string
  }
}

export interface OutboundHandoverResult {
  handed_over: number
  handed_over_at: string
}

// ── Hàng trả về (khiếu nại đã được CSKH chấp thuận) ──

/** AWAITING: chờ bưu tá giao · INSPECTING: đã nhận, đang kiểm tra ngoại quan · COMPLETED: đã xử lý xong */
export type ReturnStage = 'AWAITING' | 'INSPECTING' | 'COMPLETED'
/** Kết quả đối chiếu hiện vật: chưa đối chiếu / nghi tráo hàng / đúng hiện vật ban đầu */
export type ReturnCheck = 'PENDING' | 'SUSPECTED' | 'MATCHED'
export type ReturnReason = 'DAMAGED' | 'NOT_AS_DESCRIBED' | 'LATE_DELIVERY' | 'WRONG_ITEM'
/** RESTOCKED: hoàn kho chờ bán lại · RETURNED_TO_SELLER: trả người bán · ESCALATED: chuyển xử lý nghi vấn */
export type ReturnResolution = 'RESTOCKED' | 'RETURNED_TO_SELLER' | 'ESCALATED'

export interface ReturnItem {
  /** Mã khiếu nại: chỉ dùng làm key/API, không hiển thị làm nhãn */
  return_id: string
  item_name: string
  category: string
  image_url: string | null
  /** Ảnh gốc chụp lúc xuất kho, để so độ mài mòn và vi khuyết */
  original_images: string[]
  buyer_name: string
  buyer_city: string
  carrier: string
  tracking_code: string
  reason: ReturnReason
  reason_note: string
  stage: ReturnStage
  check: ReturnCheck
  check_note: string
  arrived_at: string | null
  resolution: ReturnResolution | null
  completed_at: string | null
  /** Các trường dưới đây là đề xuất bổ sung cho màn tiếp nhận; backend có thể chưa trả */
  /** Chỉ với kiện AWAITING: đang trung chuyển, hay đã tới bưu cục phát / cửa kho */
  transit?: ReturnTransit
  /** Hàng Premium do Luna Cyana nhận và lưu kho (ký gửi Premium) */
  premium?: boolean
  seller_name?: string
  /** Hạng thành viên của người mua, vd. "VIP Diamond" */
  buyer_tier?: string | null
  refund_value?: number
  /** Thời điểm CSKH chấp thuận khiếu nại */
  approved_at?: string
  insured?: boolean
  /** Lộ trình vận đơn hoàn: điểm đi → trung chuyển → kho */
  route?: { label: string; at: string | null; done: boolean }[]
  /** Trạng thái mới nhất từ GHN */
  transit_status?: string
  transit_detail?: string
}

export type ReturnTransit = 'IN_TRANSIT' | 'AT_HUB'

export interface ReturnListParams {
  stage?: ReturnStage
  transit?: ReturnTransit
  premium?: boolean
  q?: string
  page: number
  size: number
}

export interface ReturnListResponse {
  data: ReturnItem[]
  pagination: import('./common').Pagination
  counts: Record<ReturnStage, number> & Partial<Record<ReturnTransit | 'ALL', number>>
  summary: {
    /** Đề xuất bổ sung: kiện đã nhận & kiểm định trong hôm nay, số biên bản sai lệch niêm phong */
    completed_today?: number
    seal_mismatch?: number
    handed_this_shift: number
    avg_inspect_minutes: number
    mismatch_rate: number
    quarantine_bay: string
    quarantine_ready: boolean
    camera_name: string
    camera_online: boolean
  }
}

export interface ReturnTagCheck {
  match: boolean
  message: string
}

export interface ReturnInspectionPayload {
  resolution: Exclude<ReturnResolution, 'ESCALATED'>
  packaging_ok: boolean
  tag_code: string
  wear_matches_original: boolean
  note: string
  video: Blob
  photos: Blob[]
}

export interface ReturnFlagPayload {
  reason: string
  tag_code: string | null
  video: Blob | null
  photos: Blob[]
}

// ── Sơ đồ kho: dãy > kệ > tầng > ô (đồ nặng để dưới, đồ nhẹ để trên) ──

/** Kiện ký gửi đang nằm trong kho */
export interface WarehouseMapItem {
  inbound_id: string
  consignment_id: string
  product_name: string
  image_url: string | null
  /** Cân nặng dùng để xếp: số vừa cân, không có thì số khai báo */
  weight_kg: number | null
  received_at: string | null
  /** Chỉ có ở kiện đang nằm trong ô */
  assigned_at?: string | null
  /** Kiện nặng hơn sức chịu tải của ô đang chứa nó */
  overweight?: boolean
  /** Chỉ có ở kiện chưa xếp ô: ô vừa nhất hệ thống gợi ý */
  suggested_slot?: string | null
  /** Kho này hết ô vừa với kiện: các kho khác còn ô đủ sức chịu tải (nhiều chỗ trước) */
  other_warehouses?: { warehouse_id: number; name: string; free_slots: number }[]
}

export interface WarehouseSlot {
  /** A-02-T3-1 = dãy A, kệ 02, tầng 3, ô 1 */
  slot_code: string
  /** SHELF = ô trên kệ · FLOOR = ô pallet ở khu sàn cho hàng quá tải */
  kind: 'SHELF' | 'FLOOR'
  zone: string
  rack: number
  /** 1 = tầng sát sàn */
  level: number
  position: number
  max_weight_kg: number
  /** Số kiện tối đa: ô kệ 1, ô pallet nhiều kiện */
  max_items: number
  /** Các kiện đang nằm trong ô (ô kệ tối đa 1) */
  items: WarehouseMapItem[]
  /** Kiện đầu tiên trong ô, tiện cho ô kệ */
  item: WarehouseMapItem | null
  /** Tổng cân nặng các kiện trong ô */
  load_kg: number
  /** Tổng cân nặng vượt sức chịu tải của ô */
  overloaded: boolean
}

export interface WarehouseMap {
  warehouses: { warehouse_id: number; name: string }[]
  warehouse: { warehouse_id: number; name: string }
  /** Sức chịu tải từng tầng, tầng 1 trước */
  levels: { level: number; max_weight_kg: number }[]
  /** Khu sàn / pallet: sức chịu tải mỗi ô pallet */
  floor: { max_weight_kg: number; max_items: number }
  slots: WarehouseSlot[]
  unplaced: WarehouseMapItem[]
  stats: { total: number; used: number; free: number; overweight: number; unplaced: number }
}
