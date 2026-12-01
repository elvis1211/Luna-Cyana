export type ProductStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export interface Product {
  productId: string
  categoryId: string
  discountId: string | null
  productName: string
  description: string
  price: number
  currency: string
  status: ProductStatus
  /** Ảnh chính (tuỳ chọn — chưa có thì UI dùng nền gradient mặc định) */
  imageUrl?: string | null
  stockQuantity?: number
  createdAt: string
  /** Số đo đóng gói (trang chi tiết): thiếu thì chưa tính được phí GHN, chưa mua được */
  shippingWeightGrams?: number | null
  shippingLengthCm?: number | null
  shippingWidthCm?: number | null
  shippingHeightCm?: number | null
}

/** Đủ số đo đóng gói hợp lệ (cùng ngưỡng backend: 1–50.000 g, mỗi chiều 1–200 cm) để tính phí giao hàng */
export function hasParcelData(p: Pick<Product, 'shippingWeightGrams' | 'shippingLengthCm' | 'shippingWidthCm' | 'shippingHeightCm'>): boolean {
  const inRange = (v: number | null | undefined, max: number) => v != null && v >= 1 && v <= max
  return inRange(p.shippingWeightGrams, 50000) && inRange(p.shippingLengthCm, 200) && inRange(p.shippingWidthCm, 200) && inRange(p.shippingHeightCm, 200)
}

export interface ProductListResponse {
  page: number
  size: number
  total: number
  items: Product[]
}

export interface ProductDetail extends Product {
  categoryName: string
  brand?: string
  quantityLabel?: string
  conditionNote?: string
  images?: { url: string; caption: string }[]
  attributes?: { label: string; value: string }[]
}
export interface ProductImagesResponse { data: ProductImage[] }

export interface ProductListParams {
  keyword?: string
  /** Một hoặc nhiều mã danh mục cách nhau dấu phẩy (CAT-001,CAT-003) */
  categoryId?: string
  /** Trang cửa hàng: chỉ sản phẩm của người bán này (USR-007) */
  sellerId?: string
  minPrice?: number
  maxPrice?: number
  /** Theo API_LIST_FULL: mặc định createdAt DESC; có keyword thì mặc định relevance (điểm BM25 + fuzzy) */
  sortBy?: 'createdAt' | 'price' | 'relevance'
  order?: 'asc' | 'desc'
  page?: number
  size?: number
}

/** Một dòng của GET /product/my_products (màn My Inventory của Seller) */
export interface MyProduct {
  product_id: string
  product_name: string
  category_name: string
  price: number
  primary_image_url: string | null
  status: ProductStatus
  has_active_auction: boolean
  created_at: string
}

export interface MyProductsParams {
  keyword?: string
  categoryId?: string
  status?: ProductStatus
  sortBy?: 'createdAt'
  order?: 'asc' | 'desc'
  page?: number
  size?: number
}

export interface MyProductsResponse {
  page: number
  size: number
  total: number
  items: MyProduct[]
}

/** Body của DELETE /product/{productId} */
export interface DeleteProductResponse {
  message: string
  productId: string
}

/** Body của POST /product/create_product (khớp CreateProductRequest.java của backend) */
export interface CreateProductRequest {
  /** Id danh mục đúng như GET /category/category_list trả về (vd "CAT-002" hoặc "2") */
  categoryId: string
  productName: string
  /** Backend giới hạn 50 ký tự (cột product_condition VARCHAR(50)) */
  productCondition?: string
  /** Thương hiệu / nghệ nhân / nhà chế tác (backend gọi là productBranch) */
  productBranch?: string
  description?: string
  price: number
  totalQuantity: number
  warehouseId?: number
  sku?: string
  /** Chỉ nhận URL http(s) hoặc đường dẫn bắt đầu bằng "/" — ảnh upload đi qua uploadProductImages */
  imageUrl?: string
}

/** Body của PUT /product/{productId} (khớp UpdateProductRequest.java của backend) */
export interface UpdateProductRequest {
  categoryId: string
  productName: string
  productCondition?: string
  productBranch?: string
  description: string
  price: number
  totalQuantity: number
}

/** Body 201 của POST /product/create_product */
export interface CreateProductResponse {
  productId: string
  categoryId: string
  productName: string
  description: string | null
  price: number
  status: ProductStatus
  createdAt: string
  inventoryId: string
  warehouseId: number
  sku: string
  totalQuantity: number
  primaryImageUrl: string | null
}

export interface ProductImage {
  image_id: string
  product_id: string
  image_url: string
  is_primary: boolean
  display_order: number
}

/** Body 200 của GET /product/{productId}/images — sắp theo display_order */
export interface ProductImagesResponse {
  product_id: string
  data: ProductImage[]
}

/** Body 201 của POST /product/{productId}/images */
export interface UploadProductImagesResponse {
  message: string
  data: ProductImage[]
}

/**
 * Body 200 của GET /product/{productId} — chi tiết sản phẩm kèm tên danh mục.
 * Dùng chung cho trang lot của Buyer (AuctionLotPage) và trang Item Details của Seller.
 */
export interface ProductDetail {
  productId: string
  categoryId: string
  discountId: string | null
  productName: string
  description: string
  price: number
  currency: string
  categoryName: string
  status: ProductStatus
  createdAt: string
  // ── Trường hiển thị (chưa có trong API_LIST_FULL — tuỳ chọn, BE bổ sung dần) ──
  /** Thương hiệu / nhà chế tác (backend lưu ở cột product_branch) */
  brand?: string
  /** VD "1 Lot (Single Sovereign Asset)" */
  quantityLabel?: string
  /** Mô tả tình trạng do seller cung cấp (backend lưu ở cột product_condition) */
  conditionNote?: string
  /** Ảnh lưu trữ của lot, ảnh đầu tiên là ảnh chính */
  images?: { url: string; caption: string }[]
  /** Thông số nổi bật, VD Caliber / Casemaker */
  attributes?: { label: string; value: string }[]
  /** Người bán (USR-007): thẻ cửa hàng trên trang chi tiết */
  sellerId?: string
  // ── Chỉ trang Item Details của Seller dùng ──
  /** Tổng số lượng trong kho (Inventory.totalQuantity) */
  totalQuantity?: number
  /** Thời điểm cập nhật gần nhất (ISO) */
  updatedAt?: string
  /** true nếu sản phẩm đang nằm trong một phiên đấu giá (đang chạy) */
  hasActiveAuction?: boolean
}
