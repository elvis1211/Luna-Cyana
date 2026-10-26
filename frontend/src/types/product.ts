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
  categoryId?: string
  minPrice?: number
  maxPrice?: number
  page?: number
  size?: number
}

/** Một dòng của GET /product/my_products (màn My Inventory của Seller) */
export interface MyProduct {
  product_id: string
  product_name: string
  category_name: string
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

/** Body 201 của POST /product/{productId}/images */
export interface UploadProductImagesResponse {
  message: string
  data: ProductImage[]
}
