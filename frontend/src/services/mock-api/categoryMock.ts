// MOCK API — Category (dùng khi VITE_USE_MOCK_API=true)
// Tên danh mục khớp database/seed_dev_inventory.sql; id là số như cột BIGINT ở DB.
import type { Category, CategoryListParams, CategoryListResponse } from '../../types/category'
import { mockDelay } from './mockUtils'

export const MOCK_CATEGORIES: Category[] = [
  { categoryId: '1', categoryName: 'Haute Horologerie', description: 'Luxury watches', status: 'ACTIVE' },
  { categoryId: '2', categoryName: 'Fine Art & Sculpture', description: 'Paintings and sculptures', status: 'ACTIVE' },
  { categoryId: '3', categoryName: 'High Jewelry', description: 'Fine jewelry and gemstones', status: 'ACTIVE' },
  { categoryId: '4', categoryName: 'Post-War Art', description: 'Post-war and contemporary art', status: 'ACTIVE' },
  { categoryId: '5', categoryName: 'Rare Automobilia', description: 'Collectible automobilia', status: 'ACTIVE' },
  { categoryId: '6', categoryName: 'Historical Manuscripts', description: 'Manuscripts and rare books', status: 'ACTIVE' },
  { categoryId: '7', categoryName: 'Impressionist Art', description: 'Impressionist works', status: 'ACTIVE' },
]

/** GET /category/category_list — keyword, status, page, size */
export async function list(params: CategoryListParams = {}): Promise<CategoryListResponse> {
  await mockDelay()
  const { keyword, status, page = 1, size = 20 } = params
  const kw = keyword?.trim().toLowerCase()
  const filtered = MOCK_CATEGORIES.filter(
    (c) => (!kw || c.categoryName.toLowerCase().includes(kw)) && (!status || c.status === status),
  ).sort((a, b) => a.categoryName.localeCompare(b.categoryName))
  const start = (page - 1) * size
  return { page, size, total: filtered.length, items: filtered.slice(start, start + size) }
}
