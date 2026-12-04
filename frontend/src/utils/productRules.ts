// Quy tắc dữ liệu khi Seller thêm/sửa sản phẩm (BR-INV-02, BR-INV-03, BR-INV-04, BR-CAT-01).
// Dùng chung cho form và mock để thông báo lỗi giống nhau; backend vẫn là nơi kiểm tra cuối cùng.
import type { ProductInput } from '../types/sellerProduct'
import { DIRECT_DESCRIPTION_MAX, DIRECT_DESCRIPTION_MIN, IMAGE_MAX, IMAGE_MIN } from './reviewCriteria'

export const IMAGE_MAX_MB = 2
/** Đặc tả v0.8 (BR-INV-03) bỏ TIFF vì trình duyệt không hiển thị được */
export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp'
const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp']
/** Giới hạn độ dài cột ở backend */
export const NAME_MAX = 150
/** Tình trạng là textarea tự do (v0.8 mục 3.1–3.2); trần bằng Mô tả, khớp ProductLimits.CONDITION_MAX ở backend */
export const CONDITION_MAX = 2000

export type ProductFieldErrors = Partial<Record<keyof ProductInput, string>>

/** Lý do một file ảnh bị từ chối, hoặc null nếu hợp lệ (JPEG/PNG/WebP, ≤ 2MB). */
export function imageFileProblem(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!IMAGE_EXT.includes(ext)) return `${file.name}: chỉ nhận JPEG, PNG hoặc WebP.`
  if (file.size > IMAGE_MAX_MB * 1024 * 1024) return `${file.name}: vượt quá ${IMAGE_MAX_MB}MB.`
  return null
}

/** Kiểm tra toàn bộ dữ liệu; `imageCount` là số ảnh sẽ có sau khi lưu. */
export function validateProduct(input: Omit<ProductInput, 'image_urls'>, imageCount: number): ProductFieldErrors {
  const errors: ProductFieldErrors = {}
  if (!Number.isInteger(input.shipping_weight_grams) || (input.shipping_weight_grams ?? 0) < 1 || (input.shipping_weight_grams ?? 0) > 50000) errors.shipping_weight_grams = 'Khối lượng đóng gói (g): nhập số nguyên từ 1 đến 50000 theo số đo thực tế.'
  if (!Number.isInteger(input.shipping_length_cm) || (input.shipping_length_cm ?? 0) < 1 || (input.shipping_length_cm ?? 0) > 200) errors.shipping_length_cm = 'Chiều dài đóng gói (cm): nhập số nguyên từ 1 đến 200 theo số đo thực tế.'
  if (!Number.isInteger(input.shipping_width_cm) || (input.shipping_width_cm ?? 0) < 1 || (input.shipping_width_cm ?? 0) > 200) errors.shipping_width_cm = 'Chiều rộng đóng gói (cm): nhập số nguyên từ 1 đến 200 theo số đo thực tế.'
  if (!Number.isInteger(input.shipping_height_cm) || (input.shipping_height_cm ?? 0) < 1 || (input.shipping_height_cm ?? 0) > 200) errors.shipping_height_cm = 'Chiều cao đóng gói (cm): nhập số nguyên từ 1 đến 200 theo số đo thực tế.'
  const direct = input.inventory_type === 'DIRECT_SALE'
  const name = input.name.trim()
  const description = input.description.trim()

  if (!input.category_id) errors.category_id = 'Chọn một danh mục.'
  // Thương hiệu bắt buộc chọn: một lựa chọn của danh mục, hoặc "Khác" nếu không có trong danh sách
  if (!input.brand?.trim()) errors.brand = 'Chọn thương hiệu, hoặc chọn "Khác" nếu không có trong danh sách.'
  if (!name) errors.name = 'Nhập tên sản phẩm.'
  else if (name.length > NAME_MAX) errors.name = `Tên tối đa ${NAME_MAX} ký tự.`

  if (!Number.isInteger(input.quantity) || input.quantity < 1) errors.quantity = 'Số lượng phải là số nguyên từ 1.'
  else if (input.serial?.trim() && input.quantity !== 1) errors.quantity = 'Sản phẩm có Serial thì số lượng phải bằng 1.'

  const condition = input.condition?.trim() ?? ''
  if (!direct && !condition) errors.condition = 'Hàng Kho Ký Gửi bắt buộc khai báo tình trạng.'
  else if (condition.length > CONDITION_MAX) errors.condition = `Tình trạng tối đa ${CONDITION_MAX} ký tự.`

  if (!description) errors.description = 'Nhập mô tả sản phẩm.'
  else if (direct && (description.length < DIRECT_DESCRIPTION_MIN || description.length > DIRECT_DESCRIPTION_MAX)) {
    errors.description = `Mô tả hàng bán trực tiếp dài ${DIRECT_DESCRIPTION_MIN}–${DIRECT_DESCRIPTION_MAX} ký tự.`
  }

  // Chỉ Kho Mua ngay nhập giá bán. Kho Ký Gửi không nhập giá: giá sàn mong muốn khai báo khi gửi yêu cầu ký gửi lên phiên.
  if (direct && (input.price == null || !Number.isInteger(input.price) || input.price <= 0)) {
    errors.price = 'Nhập giá bán (VND, số nguyên lớn hơn 0).'
  }

  if (imageCount < IMAGE_MIN || imageCount > IMAGE_MAX) errors.image_urls = `Cần từ ${IMAGE_MIN} đến ${IMAGE_MAX} ảnh.`
  return errors
}
