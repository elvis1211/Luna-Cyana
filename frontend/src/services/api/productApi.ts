// Gọi API thật — Endpoint: /api/v1/product
import type {
  CreateProductRequest,
  CreateProductResponse,
  DeleteProductResponse,
  MyProductsParams,
  MyProductsResponse,
  ProductListParams,
  ProductDetail,
  ProductImagesResponse,
  ProductListResponse,
  UpdateProductRequest,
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
/** PUT /product/{productId} — sửa sản phẩm; 409 nếu đang trong phiên đấu giá còn hiệu lực */
export const updateProduct = (productId: string, body: UpdateProductRequest) =>
  request<CreateProductResponse>('PUT', `/product/${encodeURIComponent(productId)}`, body)

export const uploadProductImages = (productId: string, files: File[]) => {
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  return request<UploadProductImagesResponse>('POST', `/product/${encodeURIComponent(productId)}/images`, form)
}

/** GET /product/{productId} — chi tiết một sản phẩm (kèm tên danh mục). Trang lot (buyer) và Item Details (seller) dùng chung. */
export const detail = (productId: string) =>
  request<ProductDetail>('GET', `/product/${encodeURIComponent(productId)}`)

export const getProduct = detail

/** GET /product/{productId}/images — ảnh của sản phẩm, sắp theo display_order */
export const getProductImages = (productId: string) =>
  request<ProductImagesResponse>('GET', `/product/${encodeURIComponent(productId)}/images`)
