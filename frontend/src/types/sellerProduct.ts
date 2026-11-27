// Kho Seller: thêm sản phẩm vào Kho Bày Bán / Kho Ký Gửi, theo dõi duyệt, sửa sản phẩm đã duyệt.
// Nguồn: Đặc tả nghiệp vụ v0.7 (§7 FLOW A) và Đặc tả bàn giao Dev (§5.2).
import type { Pagination } from './common'
import type { InventoryType, ProductField, ProductSnapshot, SubmissionRound } from './reviewTask'

/** Trạng thái duyệt của sản phẩm (catalog.product.review_status, V26). Chỉ APPROVED mới hiện công khai. */
export type SellerProductStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'

/** Bản sửa của sản phẩm đã duyệt (catalog.product_revision): bản đang bán vẫn hiệu lực trong lúc chờ */
export interface ProductRevision {
  revision_id: string
  status: 'PENDING_REVIEW' | 'REJECTED'
  submitted_at: string
  reviewed_at: string | null
  reject_reason: string | null
  /** Nội dung đề xuất */
  payload: ProductSnapshot
  changed_fields: ProductField[]
}

/** Một dòng của GET /seller/products */
export interface SellerProductSummary {
  product_id: string
  inventory_type: InventoryType
  status: SellerProductStatus
  name: string
  category_name: string
  cover_url: string | null
  /** Chỉ Kho Bày Bán */
  price: number | null
  quantity: number
  /** Lần gửi duyệt hiện tại của hồ sơ thêm mới */
  submission_no: number
  updated_at: string
  /** Trạng thái bản sửa gần nhất, null nếu không có */
  revision_status: ProductRevision['status'] | null
  /** Có giá trị khi sản phẩm đang ràng buộc phiên đấu giá / đơn hàng nên không sửa được (OPEN-12) */
  locked_reason: string | null
  /** Phản hồi của bộ phận thẩm định khi hồ sơ không đạt (chỉ có khi status = REJECTED) */
  reject_reason?: string | null
}

/** GET /seller/products/{id} */
export interface SellerProductDetail extends Omit<SellerProductSummary, 'revision_status' | 'name' | 'category_name' | 'cover_url' | 'price' | 'quantity' | 'reject_reason'> {
  category_id: string
  /** Bản đang áp dụng (APPROVED) hoặc bản đã gửi duyệt gần nhất (PENDING_REVIEW / REJECTED) */
  product: ProductSnapshot
  submitted_at: string
  reviewed_at: string | null
  /** Phản hồi của REVIEW khi hồ sơ thêm mới không đạt */
  reject_reason: string | null
  history: SubmissionRound[]
  revision: ProductRevision | null
}

/** Body của POST /seller/products và PUT /seller/products/{id} */
export interface ProductInput {
  shipping_weight_grams?: number | null
  shipping_length_cm?: number | null
  shipping_width_cm?: number | null
  shipping_height_cm?: number | null

  /** Không đổi được sau khi tạo (BR-INV-01) */
  inventory_type: InventoryType
  category_id: string
  name: string
  brand: string | null
  serial: string | null
  quantity: number
  condition: string | null
  description: string
  /** Giá bán (Kho Bày Bán) hoặc giá mong muốn (Kho Ký Gửi). Backend bắt buộc có giá ở cả hai kho. */
  price: number | null
  /** URL ảnh đã tải lên (POST /seller/products/images), ảnh đầu là ảnh chính */
  image_urls: string[]
}

/**
 * Kết quả lưu:
 * SUBMITTED = sản phẩm mới đã gửi REVIEW; RESUBMITTED = sửa hồ sơ không đạt và gửi lại (lần gửi N+1);
 * REVISION_SUBMITTED = bản sửa sản phẩm đã duyệt đang chờ duyệt;
 * APPLIED_DIRECTLY = chỉ đổi giá/số lượng Kho Bày Bán nên cập nhật ngay, không cần duyệt (§7.3).
 */
export type SaveOutcome = 'SUBMITTED' | 'RESUBMITTED' | 'REVISION_SUBMITTED' | 'APPLIED_DIRECTLY'

export interface SaveProductResponse {
  outcome: SaveOutcome
  product: SellerProductDetail
}

export interface SellerProductListParams {
  inventory_type?: InventoryType
  status?: SellerProductStatus
  keyword?: string
  page?: number
  size?: number
}

export interface SellerProductListResponse {
  data: SellerProductSummary[]
  pagination: Pagination
}

export interface UploadImagesResponse {
  urls: string[]
}
