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

export interface ProductListParams {
  keyword?: string
  categoryId?: string
  minPrice?: number
  maxPrice?: number
  page?: number
  size?: number
}
