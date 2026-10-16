// MOCK API — Product (dùng khi VITE_USE_MOCK_API=true)
import type { Product, ProductListResponse } from '../../types/product'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

function mockProducts(): Product[] {
  const base = { categoryId: 'CAT-001', discountId: null, currency: 'VND', status: 'ACTIVE' as const, imageUrl: MOCK_PRODUCT_IMAGE }
  const createdAt = '2026-10-01T00:00:00Z'
  return [
    { ...base, productId: 'PRD001', productName: 'The Constellation Tourbillon', description: 'Unique piece in rose gold & aventurine. Certified provenance from a Geneva private collection.', price: 1_850_000_000, stockQuantity: 5, createdAt },
    { ...base, productId: 'PRD002', productName: 'Post-War & Contemporary European Masters', description: 'Curated session of post-war European painting.', price: 3_420_000_000, stockQuantity: 3, createdAt },
    { ...base, productId: 'PRD003', productName: 'Imperial Jadeite & Rare Burmese Rubies', description: 'Rare gemstones with full laboratory certification.', price: 890_000_000, stockQuantity: 4, createdAt },
    { ...base, productId: 'PRD004', productName: '1962 Maranello Monoposto Grand Prix Archive', description: 'Grand Prix archive with original documentation.', price: 4_500_000_000, stockQuantity: 1, createdAt },
  ]
}

export async function list(): Promise<ProductListResponse> {
  await mockDelay()
  const items = mockProducts()
  return { page: 1, size: 20, total: items.length, items }
}
