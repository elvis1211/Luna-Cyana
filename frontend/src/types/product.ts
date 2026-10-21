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
