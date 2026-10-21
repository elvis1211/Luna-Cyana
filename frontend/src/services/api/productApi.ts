// Gọi API thật — Endpoint: /api/v1/product
import type {
  DeleteProductResponse,
  MyProductsParams,
  MyProductsResponse,
  ProductDetail,
  ProductListParams,
  ProductListResponse,
} from '../../types/product'
import { request, toQuery } from './httpClient'

export const list = (params?: ProductListParams) =>
  request<ProductListResponse>('GET', `/product/product_list${toQuery({ ...params })}`)

/** GET /product/my_products — sản phẩm do chính seller tạo (My Inventory) */
export const myProducts = (params?: MyProductsParams) =>
  request<MyProductsResponse>('GET', `/product/my_products${toQuery({ ...params })}`)

/** GET /product/{productId} — chi tiết sản phẩm kèm tên danh mục */
export const detail = (productId: string) =>
  request<ProductDetail>('GET', `/product/${encodeURIComponent(productId)}`)

/** DELETE /product/{productId} — xoá sản phẩm khỏi inventory của seller */
export const deleteMyProduct = (productId: string) =>
  request<DeleteProductResponse>('DELETE', `/product/${encodeURIComponent(productId)}`)
