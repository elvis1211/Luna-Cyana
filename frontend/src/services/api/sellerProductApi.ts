// Gọi API thật — Kho Seller (Đặc tả bàn giao Dev §5.2)
import type {
  ProductInput,
  SaveProductResponse,
  SellerProductDetail,
  SellerProductListParams,
  SellerProductListResponse,
  UploadImagesResponse,
} from '../../types/sellerProduct'
import { request, toQuery } from './httpClient'

/** GET /seller/products?inventory_type=&status= — danh sách theo kho/trạng thái */
export const listMyProducts = (params: SellerProductListParams = {}) =>
  request<SellerProductListResponse>('GET', `/seller/products${toQuery({ ...params })}`)

/** GET /seller/products/{id} — chi tiết kèm lịch sử duyệt và bản sửa (API bổ sung, chưa có trong §5.2) */
export const getMyProduct = (productId: string) =>
  request<SellerProductDetail>('GET', `/seller/products/${encodeURIComponent(productId)}`)

/**
 * POST /seller/products/images — multipart, field `files`; trả URL để gắn vào body tạo/sửa.
 * Tải ảnh trước rồi mới gửi duyệt để bản sửa không ghi đè ảnh của bản đang bán (khác §5.2: ảnh không gắn theo product_id).
 */
export const uploadProductImages = (files: File[]) => {
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  return request<UploadImagesResponse>('POST', '/seller/products/images', form)
}

/** POST /seller/products — tạo sản phẩm vào kho DIRECT_SALE hoặc CONSIGNMENT và sinh yêu cầu REVIEW loại CREATE */
export const createProduct = (body: ProductInput) =>
  request<SaveProductResponse>('POST', '/seller/products', body)

/**
 * PUT /seller/products/{id}:
 * hồ sơ Không đạt → cập nhật và gửi lại; sản phẩm đã duyệt → tạo bản sửa chờ REVIEW (bản cũ vẫn hiệu lực);
 * chỉ đổi giá/số lượng Kho Bày Bán → áp dụng ngay.
 */
export const updateProduct = (productId: string, body: ProductInput) =>
  request<SaveProductResponse>('PUT', `/seller/products/${encodeURIComponent(productId)}`, body)
