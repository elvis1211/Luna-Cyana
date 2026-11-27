// Checklist kiểm duyệt theo loại kho (Đặc tả nghiệp vụ v0.7 §7.2) và quy tắc khoá tiêu chí khi duyệt bản sửa (§7.3).
// Giá bán KHÔNG phải tiêu chí REVIEW: chỉ để xem đối chiếu hồ sơ.
import type { CriterionKey, InventoryType, ProductField } from '../types/reviewTask'

export interface ReviewCriterion {
  key: CriterionKey
  title: string
  description: string
  /** Trường dữ liệu mà tiêu chí này đánh giá: đổi trường nào thì phải đánh giá lại tiêu chí đó */
  fields: ProductField[]
}

const DIRECT_CRITERIA: ReviewCriterion[] = [
  {
    key: 'NAME',
    title: 'Tên sản phẩm phù hợp',
    description: 'Nội dung, từ ngữ rõ ràng và phù hợp; không chứa từ ngữ vi phạm.',
    fields: ['name'],
  },
  {
    key: 'IMAGES',
    title: 'Hình ảnh phù hợp',
    description: 'Ảnh có nội dung phù hợp và liên quan tới sản phẩm; 3–10 ảnh.',
    fields: ['image_urls'],
  },
  {
    key: 'DESCRIPTION',
    title: 'Mô tả hợp lệ',
    description: 'Không spam, không có nội dung không phù hợp; dài 25–250 ký tự.',
    fields: ['description'],
  },
]

const CONSIGN_CRITERIA: ReviewCriterion[] = [
  {
    key: 'NAME_CATEGORY',
    title: 'Tên và danh mục khớp vật phẩm',
    description: 'Tên rõ ràng, nhất quán với ảnh; danh mục đúng loại vật phẩm.',
    fields: ['name', 'category'],
  },
  {
    key: 'IMAGES',
    title: 'Ảnh thể hiện được sản phẩm',
    description: 'Ảnh rõ, hợp lý so với khai báo; có Serial thì có ảnh minh chứng Serial.',
    fields: ['image_urls', 'serial'],
  },
  {
    key: 'DESCRIPTION',
    title: 'Mô tả hợp lý, nhất quán',
    description: 'Mô tả khớp dữ liệu và ảnh; Brand (nếu khai báo) hợp lý, không xác nhận thật/giả.',
    fields: ['description', 'brand'],
  },
  {
    key: 'CONDITION',
    title: 'Tình trạng hợp lý',
    description: 'Đã khai báo tình trạng, hợp lý theo thông tin và ảnh Seller cung cấp; không kiểm định vật lý.',
    fields: ['condition'],
  },
]

export function criteriaFor(inventory: InventoryType): ReviewCriterion[] {
  return inventory === 'CONSIGNMENT' ? CONSIGN_CRITERIA : DIRECT_CRITERIA
}

/**
 * Tiêu chí bị khoá khi duyệt bản sửa: đã đạt ở bản đang áp dụng và không có trường nào liên quan bị đổi.
 * Backend trả `locked_criteria`; hàm này dùng cho mock và để kiểm tra chéo.
 */
export function lockedCriteriaFor(inventory: InventoryType, changed: ProductField[]): CriterionKey[] {
  return criteriaFor(inventory)
    .filter((criterion) => !criterion.fields.some((field) => changed.includes(field)))
    .map((criterion) => criterion.key)
}

export const FIELD_LABEL: Record<ProductField, string> = {
  shipping_weight_grams: 'Khối lượng đóng gói (g)',
  shipping_length_cm: 'Chiều dài đóng gói (cm)',
  shipping_width_cm: 'Chiều rộng đóng gói (cm)',
  shipping_height_cm: 'Chiều cao đóng gói (cm)',

  name: 'Tên sản phẩm',
  category: 'Danh mục',
  brand: 'Thương hiệu',
  serial: 'Serial',
  quantity: 'Số lượng',
  condition: 'Tình trạng',
  description: 'Mô tả',
  image_urls: 'Hình ảnh',
  price: 'Giá bán',
}

export const INVENTORY_LABEL: Record<InventoryType, string> = {
  DIRECT_SALE: 'Kho Bày Bán',
  CONSIGNMENT: 'Kho Ký Gửi',
}

export const REQUEST_TYPE_LABEL = {
  CREATE: 'Thêm mới',
  EDIT: 'Chỉnh sửa',
} as const

/** Giới hạn theo BR-INV-03 */
export const IMAGE_MIN = 3
export const IMAGE_MAX = 10
export const DIRECT_DESCRIPTION_MIN = 25
export const DIRECT_DESCRIPTION_MAX = 250
