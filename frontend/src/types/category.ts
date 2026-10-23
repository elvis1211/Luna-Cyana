export type CategoryStatus = 'ACTIVE' | 'INACTIVE'

export interface Category {
  categoryId: string
  categoryName: string
  description: string | null
  status: CategoryStatus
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
