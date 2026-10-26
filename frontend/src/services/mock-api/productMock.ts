// MOCK API — Product (dùng khi VITE_USE_MOCK_API=true)
import type {
  CreateProductRequest,
  CreateProductResponse,
  DeleteProductResponse,
  MyProduct,
  MyProductsParams,
  MyProductsResponse,
  Product,
  ProductListResponse,
  ProductStatus,
  UploadProductImagesResponse,
} from '../../types/product'
import { ApiError } from '../apiError'
import { MOCK_CATEGORIES } from './categoryMock'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

export async function getProduct(productId: string): Promise<import('../../types/product').ProductDetail> {
  await mockDelay()
  const product = mockProducts().find(item => item.productId === productId)
  if (!product) throw new ApiError(404, 'Product not found')
  return { ...product, categoryName: '', images: product.imageUrl ? [{ url: product.imageUrl, caption: 'Primary view' }] : [] }
}
export const detail = getProduct
export async function getProductImages(productId: string): Promise<import('../../types/product').ProductImagesResponse> {
  const product = await getProduct(productId)
  return { data: (product.images ?? []).map((image, index) => ({ image_id: String(index + 1), product_id: productId,
    image_url: image.url, is_primary: index === 0, display_order: index })) }
}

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

// ── My Inventory (seller) ─────────────────────────────────────────────────────
// 86 sản phẩm để có đủ dữ liệu phân trang (khớp thiết kế: 86 items · 5 trang × 20).
const MY_PRODUCT_TOTAL = 86

const MY_PRODUCT_SEEDS: { category: string; name: string }[] = [
  { category: 'Haute Horologerie', name: "1971 Rolex Cosmograph Daytona Ref. 6263 'Big Red'" },
  { category: 'Fine Art & Sculpture', name: 'Post-War Bronze Sculpture by Alberto Giacometti Atelier' },
  { category: 'High Jewelry', name: 'Cartier Art Déco Emerald & Platinum Brooch, c. 1928' },
  { category: 'Post-War Art', name: 'Basquiat Works on Paper, 1982 (Oilstick & Acrylic)' },
  { category: 'Haute Horologerie', name: 'Patek Philippe Ref. 2499 Perpetual Calendar Chronograph' },
  { category: 'Post-War Art', name: "Lucio Fontana 'Concetto Spaziale, Attese' (1965)" },
  { category: 'Haute Horologerie', name: 'Audemars Piguet Royal Oak A-Series Jumbo Ref. 5402ST' },
  { category: 'High Jewelry', name: "Burmese 'Pigeon Blood' Unheated Ruby Ring (7.14 ct)" },
  { category: 'Rare Automobilia', name: '1963 Ferrari 250 GT Lusso Original Tool Roll & Handbook' },
  { category: 'Historical Manuscripts', name: 'William Shakespeare First Folio Single Leaf (1623)' },
  { category: 'Haute Horologerie', name: '1977 Vacheron Constantin 222 Stainless Steel Ref. 44018' },
  { category: 'Post-War Art', name: 'Cy Twombly Untitled Lithograph on Arches Paper (1970)' },
  { category: 'High Jewelry', name: 'Van Cleef & Arpels Serti Mystérieux Sapphire Earrings' },
  { category: 'Impressionist Art', name: 'Claude Monet Landscape Charcoal Study (1888)' },
  { category: 'High Jewelry', name: 'Hermès Birkin 25 Blanc Himalayan Niloticus Crocodile' },
  { category: 'Haute Horologerie', name: 'A. Lange & Söhne Datograph Perpetual Ref. 410.038' },
  { category: 'Fine Art & Sculpture', name: 'Alexander Calder Painted Sheet Metal Mobile (1961)' },
  { category: 'High Jewelry', name: 'Bulgari Serpenti Tubogas Gold & Emerald Bracelet-Watch' },
  { category: 'Haute Horologerie', name: 'F.P. Journe Chronomètre Bleu Mirror Dial Ref. CB' },
  { category: 'Fine Art & Sculpture', name: 'Egon Schiele Portrait Study in Gouache (1914)' },
]

const DAY_MS = 24 * 3_600_000

/** Mới nhất trước: mỗi sản phẩm cách nhau ~1 ngày kể từ 08/10/2026. */
function mockMyProducts(): MyProduct[] {
  const newest = Date.parse('2026-10-08T09:00:00Z')
  return Array.from({ length: MY_PRODUCT_TOTAL }, (_, i) => {
    const seed = MY_PRODUCT_SEEDS[i % MY_PRODUCT_SEEDS.length]
    const round = Math.floor(i / MY_PRODUCT_SEEDS.length)
    const status: ProductStatus = i % 11 === 4 ? 'DRAFT' : i % 13 === 7 ? 'INACTIVE' : 'ACTIVE'
    return {
      product_id: `PRD-${String(8820 - i).padStart(4, '0')}`,
      product_name: round === 0 ? seed.name : `${seed.name} — Lot ${round + 1}`,
      category_name: seed.category,
      primary_image_url: MOCK_PRODUCT_IMAGE,
      status,
      has_active_auction: status === 'ACTIVE' && i % 5 === 0,
      created_at: new Date(newest - i * DAY_MS).toISOString(),
    }
  })
}

// Giữ danh sách trong bộ nhớ để xoá xong tải lại vẫn thấy mất (reset khi F5).
let myProductsCache: MyProduct[] | null = null
const myProductStore = () => (myProductsCache ??= mockMyProducts())

/** GET /product/my_products — keyword, categoryId, status, sortBy=createdAt, order, page, size */
export async function myProducts(params: MyProductsParams = {}): Promise<MyProductsResponse> {
  await mockDelay()
  const { keyword, categoryId, status, order = 'desc', page = 1, size = 20 } = params
  const kw = keyword?.trim().toLowerCase()
  const filtered = myProductStore().filter(
    (p) =>
      (!kw || p.product_name.toLowerCase().includes(kw)) &&
      (!categoryId || p.category_name.toLowerCase().replace(/[^a-z]+/g, '-') === categoryId) &&
      (!status || p.status === status),
  )
  filtered.sort((a, b) => (order === 'asc' ? 1 : -1) * (Date.parse(a.created_at) - Date.parse(b.created_at)))
  const start = (page - 1) * size
  return { page, size, total: filtered.length, items: filtered.slice(start, start + size) }
}

/** DELETE /product/{productId} — 404 nếu không có, 409 nếu đang trong phiên đấu giá (giống backend) */
export async function deleteMyProduct(productId: string): Promise<DeleteProductResponse> {
  await mockDelay()
  const store = myProductStore()
  const index = store.findIndex((p) => p.product_id === productId)
  if (index === -1) throw new ApiError(404, 'Product not found')
  if (store[index].has_active_auction) throw new ApiError(409, 'Product is used in an auction')
  store.splice(index, 1)
  return { message: 'Product deleted', productId }
}

/** POST /product/create_product — 400 nếu thiếu/sai dữ liệu, 404 nếu categoryId không tồn tại, 409 nếu category INACTIVE */
export async function createProduct(body: CreateProductRequest): Promise<CreateProductResponse> {
  await mockDelay()
  if (!body.productName?.trim() || !(body.price > 0) || body.totalQuantity < 0) {
    throw new ApiError(400, 'Invalid product data')
  }
  const category = MOCK_CATEGORIES.find((c) => c.categoryId === body.categoryId || `CAT-${String(c.categoryId).padStart(3, '0')}` === body.categoryId)
  if (!category) throw new ApiError(404, 'Category not found')
  if (category.status !== 'ACTIVE') throw new ApiError(409, 'Category is inactive')

  const store = myProductStore()
  const productId = `PRD-${String(Date.now()).slice(-6)}`
  const createdAt = new Date().toISOString()
  // Giống backend: sản phẩm mới ở trạng thái DRAFT, xếp đầu danh sách (mới nhất)
  store.unshift({
    product_id: productId,
    product_name: body.productName.trim(),
    category_name: category.categoryName,
    primary_image_url: body.imageUrl ?? null,
    status: 'DRAFT',
    has_active_auction: false,
    created_at: createdAt,
  })
  return {
    productId,
    categoryId: body.categoryId,
    productName: body.productName.trim(),
    description: body.description ?? null,
    price: body.price,
    status: 'DRAFT',
    createdAt,
    inventoryId: `INV-${productId}`,
    warehouseId: body.warehouseId ?? 1,
    sku: body.sku ?? `SKU-${productId}`,
    totalQuantity: body.totalQuantity,
    primaryImageUrl: body.imageUrl ?? null,
  }
}

/** POST /product/{productId}/images — ảnh đầu tiên là ảnh chính. Mock không lưu file, dùng ảnh mẫu. */
export async function uploadProductImages(productId: string, files: File[]): Promise<UploadProductImagesResponse> {
  await mockDelay()
  const product = myProductStore().find((p) => p.product_id === productId)
  if (!product) throw new ApiError(404, 'Product not found')
  if (files.length === 0) throw new ApiError(400, 'No file')
  if (files.length > 10) throw new ApiError(400, 'Too many files (max 10)')
  product.primary_image_url = MOCK_PRODUCT_IMAGE
  return {
    message: 'Images uploaded',
    data: files.map((_, i) => ({
      image_id: `IMG-${productId}-${i + 1}`,
      product_id: productId,
      image_url: MOCK_PRODUCT_IMAGE,
      is_primary: i === 0,
      display_order: i + 1,
    })),
  }
}
