// Gọi API thật — Endpoint: /api/v1/product
import type {
  CreateProductRequest,
  CreateProductResponse,
  DeleteProductResponse,
  MyProductsParams,
  MyProductsResponse,
  ProductListParams,
  ProductListResponse,
  UploadProductImagesResponse,
} from '../../types/product'
import { request, toQuery } from './httpClient'

export const list = (params?: ProductListParams) =>
  request<ProductListResponse>('GET', `/product/product_list${toQuery({ ...params })}`)

/** GET /product/my_products — sản phẩm do chính seller tạo (My Inventory) */
export const myProducts = (params?: MyProductsParams) =>
  request<MyProductsResponse>('GET', `/product/my_products${toQuery({ ...params })}`)

/** DELETE /product/{productId} — xoá sản phẩm khỏi inventory của seller */
export const deleteMyProduct = (productId: string) =>
  request<DeleteProductResponse>('DELETE', `/product/${encodeURIComponent(productId)}`)

/** POST /product/create_product — thêm sản phẩm vào inventory của seller (trạng thái khởi tạo DRAFT) */
export const createProduct = (body: CreateProductRequest) =>
  request<CreateProductResponse>('POST', '/product/create_product', body)

/** POST /product/{productId}/images — multipart/form-data, field `files`; ảnh đầu tiên là ảnh chính */
export const uploadProductImages = (productId: string, files: File[]) => {
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  return request<UploadProductImagesResponse>('POST', `/product/${encodeURIComponent(productId)}/images`, form)
}
