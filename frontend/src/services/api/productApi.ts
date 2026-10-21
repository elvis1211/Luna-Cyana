// Gọi API thật — Endpoint: /api/v1/product
import type { DeleteProductResponse, MyProductsParams, MyProductsResponse, ProductListParams, ProductListResponse } from '../../types/product'
import { request, toQuery } from './httpClient'

export const list = (params?: ProductListParams) =>
  request<ProductListResponse>('GET', `/product/product_list${toQuery({ ...params })}`)

/** GET /product/my_products — sản phẩm do chính seller tạo (My Inventory) */
export const myProducts = (params?: MyProductsParams) =>
  request<MyProductsResponse>('GET', `/product/my_products${toQuery({ ...params })}`)

/** DELETE /product/{productId} — xoá sản phẩm khỏi inventory của seller */
export const deleteMyProduct = (productId: string) =>
  request<DeleteProductResponse>('DELETE', `/product/${encodeURIComponent(productId)}`)
