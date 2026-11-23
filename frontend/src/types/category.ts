export type CategoryStatus = 'ACTIVE' | 'INACTIVE'

export interface Category {
  categoryId: string
  categoryName: string
  description: string | null
  status: CategoryStatus
}

/** Lựa chọn thương hiệu / xuất xứ của một danh mục (GET /category/{id}/brands): chọn trong danh sách hoặc "Khác" */
export interface CategoryBrands {
  categoryId: string
  brands: string[]
  otherLabel: string
}

export interface CategoryListParams {
  keyword?: string
  status?: CategoryStatus
  page?: number
  size?: number
}

export interface CategoryListResponse {
  page: number
  size: number
  total: number
  items: Category[]
}
