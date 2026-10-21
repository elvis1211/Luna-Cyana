// MOCK API — Product (dùng khi VITE_USE_MOCK_API=true)
import type {
  DeleteProductResponse,
  MyProduct,
  MyProductsParams,
  MyProductsResponse,
  Product,
  ProductDetail,
  ProductListResponse,
  ProductStatus,
} from '../../types/product'
import { ApiError } from '../apiError'
import { findMockLotByProduct } from './liveAuctionMock'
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

// ── Chi tiết sản phẩm (GET /product/{productId}) — trang chi tiết lot ─────────────

interface LotCopy {
  description: string[]
  condition: string
  attributes: { label: string; value: string }[]
  captions: string[]
}

/** Nội dung mô tả theo danh mục của lot */
const CATEGORY_COPY: Record<string, LotCopy> = {
  'CAT-HOR': {
    description: [
      'Consigned from a distinguished private European collection, this timepiece is offered with full saleroom provenance and has remained in the same ownership for over three decades.',
      'The case retains crisp, unpolished lines and original hallmarks. The dial presents an even, warm patina with matching luminous plots and original hands. The movement has been inspected by the house horologist and is presented in running order.',
    ],
    condition: 'Pre-owned vintage condition. Case and lugs show minor hairline surface marks consistent with age and gentle wear. Dial and hands remain well-preserved with authentic patina; original pushers and crown intact. Movement is in running condition.',
    attributes: [
      { label: 'Movement', value: 'Manual-winding' },
      { label: 'Case', value: '37mm' },
    ],
    captions: ['Dial macro', 'Caliber', 'Hallmarks', 'Archives', 'Profile'],
  },
  'CAT-PWC': {
    description: [
      'Acquired directly from the artist’s studio and held in a single private collection since, this work is a defining example of the artist’s most celebrated period.',
      'Executed with assured, layered gesture, the composition balances raw immediacy with deliberate structure. The work is accompanied by a certificate of authenticity and a full exhibition history.',
    ],
    condition: 'Excellent overall condition. Minor handling wear to the extreme edges, not affecting the image. Colours remain vivid and fresh. Unframed examination available on request.',
    attributes: [
      { label: 'Medium', value: 'Acrylic & oilstick on canvas' },
      { label: 'Signed', value: 'Verso' },
    ],
    captions: ['Full view', 'Detail', 'Signature', 'Certificate', 'Verso'],
  },
  'CAT-IMP': {
    description: [
      'Painted during the artist’s mature period, this study is a luminous meditation on light and reflection, and a direct precursor to the monumental canvases that followed.',
      'Provenance can be traced uninterrupted from the artist’s family to the present owner. The work is recorded in the catalogue raisonné and has been exhibited internationally.',
    ],
    condition: 'Very good condition. The canvas has been lined. Minor retouching visible under UV along the lower edge. Surface clean and stable.',
    attributes: [
      { label: 'Medium', value: 'Oil on canvas' },
      { label: 'Literature', value: 'Catalogue raisonné' },
    ],
    captions: ['Full view', 'Brushwork', 'Signature', 'Archive label', 'Verso'],
  },
  'CAT-JEW': {
    description: [
      'Offered from a noble private collection, this jewel exemplifies the finest craftsmanship of its maison, combining exceptional stones with meticulous hand-finished settings.',
      'The principal stone is accompanied by an independent gemmological report confirming origin and the absence of treatment. Original fitted case included.',
    ],
    condition: 'Excellent condition. Minor surface wear to the metalwork consistent with age. All stones secure; no chips or abrasions noted under 10x loupe.',
    attributes: [
      { label: 'Metal', value: 'Platinum' },
      { label: 'Report', value: 'Independent lab' },
    ],
    captions: ['Front', 'Principal stone', 'Hallmarks', 'Lab report', 'Profile'],
  },
  'CAT-AUT': {
    description: [
      'One of the most significant motor cars of its era, this example benefits from continuous documented history and period competition provenance.',
      'Matching-numbers chassis and engine, accompanied by factory build sheets, original tool roll, and an extensive file of restoration invoices.',
    ],
    condition: 'Concours-level restoration completed by a marque specialist. Light stone chips to the front valance. Mechanically sorted and road-registered.',
    attributes: [
      { label: 'Chassis', value: 'Matching numbers' },
      { label: 'Engine', value: 'Original' },
    ],
    captions: ['Three-quarter', 'Engine bay', 'Cockpit', 'Build sheet', 'Profile'],
  },
  'CAT-LUX': {
    description: [
      'Among the most sought-after accessories in the collecting world, this example is presented in unworn condition with all original packaging.',
      'Finished with palladium hardware and accompanied by the original receipt, lock, keys, clochette and dust bag.',
    ],
    condition: 'Unworn store-fresh condition. Protective plastic remains on hardware. Faint scent of storage only.',
    attributes: [
      { label: 'Material', value: 'Niloticus crocodile' },
      { label: 'Hardware', value: 'Palladium' },
    ],
    captions: ['Front', 'Hardware', 'Stamp', 'Receipt', 'Profile'],
  },
  'CAT-CER': {
    description: [
      'Of exceptional imperial quality, this vessel is a masterpiece of the Qianlong court workshops, combining a rich cobalt ground with finely gilt lotus scrolls.',
      'Formerly in an important European collection assembled in the early twentieth century, with published exhibition history.',
    ],
    condition: 'Very good condition. Minute frits to the mouth rim; light wear to the gilding consistent with age. No restoration.',
    attributes: [
      { label: 'Period', value: 'Qianlong (1736–1795)' },
      { label: 'Mark', value: 'Six-character seal mark' },
    ],
    captions: ['Front', 'Gilt detail', 'Base mark', 'Archive', 'Profile'],
  },
}

/** Nội dung riêng cho lot trùng thiết kế Figma (Patek Philippe Ref. 2499) */
const PATEK_2499: LotCopy & { brand: string } = {
  brand: 'Patek Philippe & Cie (CH)',
  description: [
    'Consigned from an esteemed private Swiss dynastic collection, this exemplar represents the quintessential benchmark of mid-century Swiss horology. Delivered directly via the historic Patek Philippe Geneva Salons in September 1952.',
    'Features the ultra-rare First Series case profile defined by crisp rectangular chronograph pushers and an exquisite stepped concave bezel crafted by Master Casemaker Emile Vichet. The ivory enamel dial retains pristine original warm patina with sharp feuille hands, applied yellow gold Arabic numerals, and an unaltered moonphase disc. Movement number 868’331 exhibits full Geneva Seal provenance with immaculate anglaged bridges.',
  ],
  condition: CATEGORY_COPY['CAT-HOR'].condition,
  attributes: [
    { label: 'Caliber', value: '868’331' },
    { label: 'Casemaker', value: 'Emile Vichet (Key 1)' },
  ],
  captions: ['Dial macro', 'Caliber', 'Hallmarks', 'Archives', 'Profile'],
}

/** Nhà chế tác / thương hiệu suy ra từ tên lot */
const BRANDS: [string, string][] = [
  ['Rolex', 'Rolex SA (CH)'],
  ['Audemars Piguet', 'Audemars Piguet (CH)'],
  ['Basquiat', 'Estate of Jean-Michel Basquiat'],
  ['Cartier', 'Cartier Paris'],
  ['Ferrari', 'Ferrari S.p.A. · Scaglietti'],
  ['Mercedes', 'Mercedes-Benz AG'],
  ['Hermès', 'Hermès Paris'],
  ['Monet', 'Claude Monet'],
  ['Harry Winston', 'Harry Winston Inc.'],
  ['Qianlong', 'Imperial Kilns, Jingdezhen'],
  ['Burmese', 'Private Atelier, Geneva'],
]

/** GET /product/{productId} */
export async function detail(productId: string): Promise<ProductDetail> {
  await mockDelay()
  const lot = findMockLotByProduct(productId)
  if (lot) {
    const isPatek = lot.product_name.startsWith('Patek Philippe Ref. 2499')
    const copy = isPatek ? PATEK_2499 : (CATEGORY_COPY[lot.category_id] ?? CATEGORY_COPY['CAT-HOR'])
    return {
      productId: lot.product_id,
      categoryId: lot.category_id,
      discountId: null,
      productName: isPatek
        ? 'Patek Philippe Ref. 2499 First Series Yellow Gold Perpetual Calendar Chronograph (1951)'
        : lot.product_name,
      description: copy.description.join('\n\n'),
      price: lot.starting_price,
      currency: 'USD',
      categoryName: lot.category_name,
      status: 'ACTIVE',
      createdAt: new Date(Date.parse(lot.start_time) - 7 * DAY_MS).toISOString(),
      brand: isPatek ? PATEK_2499.brand : BRANDS.find(([k]) => lot.product_name.includes(k))?.[1],
      quantityLabel: '1 Lot (Single Sovereign Asset)',
      conditionNote: copy.condition,
      // Ảnh mock dùng chung: public/images/product.png
      images: copy.captions.map((caption) => ({ url: MOCK_PRODUCT_IMAGE, caption })),
      attributes: copy.attributes,
    }
  }

  const p = mockProducts().find((x) => x.productId === productId)
  if (!p) throw new ApiError(404, 'Product does not exist or is no longer on sale')
  return {
    productId: p.productId,
    categoryId: p.categoryId,
    discountId: p.discountId,
    productName: p.productName,
    description: p.description,
    price: p.price,
    currency: p.currency,
    categoryName: 'Haute Horlogerie',
    status: p.status,
    createdAt: p.createdAt,
    images: [{ url: MOCK_PRODUCT_IMAGE, caption: 'Primary view' }],
  }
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
