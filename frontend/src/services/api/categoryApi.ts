// Gọi API thật — Endpoint: /api/v1/category
import type { CategoryListParams, CategoryListResponse } from '../../types/category'
import { request, toQuery } from './httpClient'

/** GET /category/category_list — không có bộ lọc thì trả theo thứ tự danh mục chuẩn. */
export const list = (params?: CategoryListParams) =>
  request<CategoryListResponse>('GET', `/category/category_list${toQuery({ ...params })}`)
