// Gọi API thật — Endpoint: /api/v1/product
import type { ProductListParams, ProductListResponse } from '../../types/product'
import { request, toQuery } from './httpClient'

export const list = (params?: ProductListParams) =>
  request<ProductListResponse>('GET', `/product/product_list${toQuery({ ...params })}`)
