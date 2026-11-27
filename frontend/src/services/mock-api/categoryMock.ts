// MOCK API — Category (dùng khi VITE_USE_MOCK_API=true)
// Id là số như cột BIGINT ở DB.
import type { Category, CategoryBrands, CategoryListParams, CategoryListResponse } from '../../types/category'
import { mockDelay } from './mockUtils'

/** 15 danh mục chuẩn (BR-CAT-01), cùng thứ tự với V23_1__categories_15.sql nên id khớp backend */
export const MOCK_CATEGORIES: Category[] = [
  { categoryId: '1', categoryName: 'Đồng hồ', description: null, status: 'ACTIVE' },
  { categoryId: '2', categoryName: 'Túi xách hàng hiệu', description: null, status: 'ACTIVE' },
  { categoryId: '3', categoryName: 'Trang sức & đá quý', description: null, status: 'ACTIVE' },
  { categoryId: '4', categoryName: 'Sneakers', description: null, status: 'ACTIVE' },
  { categoryId: '5', categoryName: 'Trading Card', description: null, status: 'ACTIVE' },
  { categoryId: '6', categoryName: 'Figure & mô hình', description: null, status: 'ACTIVE' },
  { categoryId: '7', categoryName: 'LEGO sưu tầm', description: null, status: 'ACTIVE' },
  { categoryId: '8', categoryName: 'Đồ cổ', description: null, status: 'ACTIVE' },
  { categoryId: '9', categoryName: 'Tranh nghệ thuật', description: null, status: 'ACTIVE' },
  { categoryId: '10', categoryName: 'Máy ảnh & ống kính', description: null, status: 'ACTIVE' },
  { categoryId: '11', categoryName: 'Nhạc cụ', description: null, status: 'ACTIVE' },
  { categoryId: '12', categoryName: 'Điện thoại', description: null, status: 'ACTIVE' },
  { categoryId: '13', categoryName: 'Laptop', description: null, status: 'ACTIVE' },
  { categoryId: '14', categoryName: 'Nước hoa cao cấp', description: null, status: 'ACTIVE' },
  { categoryId: '15', categoryName: 'Mô hình xe', description: 'Mô hình xe thu nhỏ; không nhận xe thật.', status: 'ACTIVE' },
]

/** GET /category/category_list — keyword, status, page, size */
export async function list(params: CategoryListParams = {}): Promise<CategoryListResponse> {
  await mockDelay()
  const { keyword, status, page = 1, size = 20 } = params
  const kw = keyword?.trim().toLowerCase()
  const filtered = MOCK_CATEGORIES.filter(
    (c) => (!kw || c.categoryName.toLowerCase().includes(kw)) && (!status || c.status === status),
  ).sort((a, b) => Number(a.categoryId) - Number(b.categoryId))
  const start = (page - 1) * size
  return { page, size, total: filtered.length, items: filtered.slice(start, start + size) }
}

/** Mock: danh sách thật nằm ở DB (catalog.category_brand); mock chỉ có lựa chọn "Khác" */
export async function brands(categoryId: string): Promise<CategoryBrands> {
  await mockDelay()
  return { categoryId, brands: [], otherLabel: 'Khác' }
}
