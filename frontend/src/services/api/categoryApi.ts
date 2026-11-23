// Gọi API thật — Endpoint: /api/v1/category
import type { CategoryBrands, CategoryListParams, CategoryListResponse } from '../../types/category'
import { request, toQuery } from './httpClient'

/** GET /category/category_list — không có bộ lọc thì trả theo thứ tự danh mục chuẩn. */
export const list = (params?: CategoryListParams) =>
  request<CategoryListResponse>('GET', `/category/category_list${toQuery({ ...params })}`)

/** GET /category/{id}/brands — lựa chọn thương hiệu / xuất xứ cho form đăng sản phẩm (Seller không nhập tự do) */
export const brands = (categoryId: string) =>
  request<CategoryBrands>('GET', `/category/${encodeURIComponent(categoryId)}/brands`)
