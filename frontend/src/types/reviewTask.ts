// Kiểm duyệt sản phẩm vào kho Seller (REVIEW) và hàng đợi task dùng chung.
// Nguồn: Đặc tả nghiệp vụ v0.7 (§7, §16) và Đặc tả bàn giao Dev (§3, §5.3).
import type { Pagination } from './common'

export type StaffQueue = 'REVIEW' | 'AUCTION' | 'OPS' | 'FINANCE' | 'SUPPORT'

/** Task: OPEN → IN_PROGRESS (claim, lease 2 giờ) → DONE; hết lease thì về OPEN */
export type TaskStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE'

/** DIRECT_SALE = Kho Bày Bán, CONSIGNMENT = Kho Ký Gửi (BR-INV-01) */
export type InventoryType = 'DIRECT_SALE' | 'CONSIGNMENT'

/** CREATE = thêm sản phẩm vào kho, EDIT = sửa sản phẩm đã duyệt (BR-MOD-02) */
export type ReviewRequestType = 'CREATE' | 'EDIT'

export type ReviewRequestStatus = 'PENDING_REVIEW' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED'

/** Tiêu chí checklist (§7.2): Kho Bày Bán 3 tiêu chí, Kho Ký Gửi 4 tiêu chí */
export type CriterionKey = 'IMAGES' | 'NAME' | 'NAME_CATEGORY' | 'DESCRIPTION' | 'CONDITION'

export interface StaffTask {
  task_id: string
  task_type: 'PRODUCT_REVIEW'
  /** request_id của review_request */
  ref_id: string
  queue: StaffQueue
  status: TaskStatus
  assignee_id: number | string | null
  assignee_name: string | null
  /** Chỉ có khi đã claim thành công; lease_expires_at = claimed_at + 2 giờ (BR-TASK-02) */
  claimed_at: string | null
  lease_expires_at: string | null
  /** Thứ tự FIFO của hàng đợi */
  created_at: string
}

/** Thông tin hồ sơ hiển thị trong hàng đợi */
export interface ReviewRequestSummary {
  request_id: string
  product_id: string
  type: ReviewRequestType
  status: ReviewRequestStatus
  /** Lần gửi thứ N của cùng hồ sơ */
  submission_no: number
  product_name: string
  category: string
  inventory_type: InventoryType
  seller_name: string | null
  cover_url: string | null
  submitted_at: string
  /** Hạn kiểm duyệt của yêu cầu (SLA) — độc lập với lease; null khi chưa cấu hình (OPEN-07) */
  sla_due_at: string | null
}

/** Một dòng của GET /staff/queues/REVIEW/tasks */
export interface ReviewQueueTask extends StaffTask {
  review: ReviewRequestSummary
}

export interface ReviewQueueParams {
  status: Exclude<TaskStatus, 'DONE'>
  /** Lọc bổ sung (đề xuất): mã yêu cầu hoặc một phần tên sản phẩm */
  keyword?: string
  inventory_type?: InventoryType
  request_type?: ReviewRequestType
  page?: number
  size?: number
}

export interface ReviewQueueResponse {
  data: ReviewQueueTask[]
  pagination: Pagination
}

/** Dữ liệu sản phẩm của một phiên bản (bản đang áp dụng hoặc bản gửi duyệt) */
export interface ProductSnapshot {
  shipping_weight_grams?: number | null
  shipping_length_cm?: number | null
  shipping_width_cm?: number | null
  shipping_height_cm?: number | null

  name: string
  category: string
  /** Brand / nhà sản xuất: tùy chọn */
  brand: string | null
  /** Serial: tùy chọn; có Serial thì quantity = 1 (BR-INV-02) */
  serial: string | null
  quantity: number
  /** Bắt buộc với Kho Ký Gửi (BR-INV-04), tham khảo với Kho Bày Bán */
  condition: string | null
  description: string
  /** 3–10 ảnh (BR-INV-03) */
  image_urls: string[]
  /** Giá bán do Seller đặt (chỉ Kho Bày Bán) — REVIEW chỉ xem, không phải tiêu chí duyệt */
  price: number | null
}

export type ProductField = keyof ProductSnapshot

/** Người bán: điểm uy tín (khởi điểm 100, BR-REP-01) độc lập với đánh giá sao */
export interface ReviewSeller {
  seller_id: number | string
  name: string | null
  reputation_score: number | null
  approved_products: number
}

/** Một lượt gửi trong lịch sử hồ sơ */
export interface SubmissionRound {
  submission_no: number
  submitted_at: string
  result: 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewed_at: string | null
  reviewer_name: string | null
  feedback: string | null
}

/** GET /staff/review/requests/{id} */
export interface ReviewRequestDetail extends ReviewRequestSummary {
  /** Bản Seller gửi duyệt */
  product: ProductSnapshot
  /** Bản đang áp dụng — chỉ có với yêu cầu EDIT; vẫn hiệu lực tới khi bản sửa được duyệt */
  current_version: ProductSnapshot | null
  /** Các trường bị thay đổi so với current_version (EDIT) */
  changed_fields: ProductField[]
  /** Tiêu chí đã đạt ở lần trước và không bị thay đổi: khoá, không đánh giá lại (§7.3) */
  locked_criteria: CriterionKey[]
  reject_reason: string | null
  reviewed_at: string | null
  seller: ReviewSeller | null
  history: SubmissionRound[]
  task: StaffTask
}

/** Một hồ sơ mà chính staff đang đăng nhập đã quyết định (GET /staff/review/history) */
export interface ReviewHistoryItem {
  request_id: string
  task_id: string
  product_id: string
  product_name: string
  /** Dòng phụ: thương hiệu / danh mục */
  product_subtitle: string | null
  cover_url: string | null
  type: ReviewRequestType
  inventory_type: InventoryType
  /** Trường bị đổi (với hồ sơ EDIT) để mô tả loại hồ sơ */
  changed_fields: ProductField[]
  seller_id: number | string | null
  seller_name: string | null
  result: 'APPROVED' | 'REJECTED'
  reject_reason: string | null
  decided_at: string
}

export interface ReviewHistoryParams {
  /** ISO; chỉ lấy hồ sơ quyết định từ thời điểm này (vd. đầu ngày theo giờ Việt Nam) */
  decided_from?: string
  /** ISO; chỉ lấy hồ sơ quyết định TRƯỚC thời điểm này */
  decided_to?: string
  /** Mã task / mã hồ sơ, một phần tên sản phẩm hoặc tên / mã người gửi; tối đa 100 ký tự */
  keyword?: string
  result?: 'APPROVED' | 'REJECTED'
  request_type?: ReviewRequestType
  inventory_type?: InventoryType
  page?: number
  size?: number
}

export interface ReviewHistoryResponse {
  data: ReviewHistoryItem[]
  pagination: Pagination
}
