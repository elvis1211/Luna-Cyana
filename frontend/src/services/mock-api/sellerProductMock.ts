// MOCK API — Kho Seller (dùng khi VITE_USE_MOCK_API=true)
// Gửi duyệt sẽ đưa hồ sơ vào hàng đợi REVIEW của reviewTaskMock; Staff quyết định thì cập nhật lại ở đây.
import birkinImg from '../../assets/guest/hermes-himalaya-birkin.jpg'
import watchImg from '../../assets/guest/atlantic-swiss-at-52780.jpg'
import ringImg from '../../assets/guest/diamond-ring.jpg'
import type { ProductField, ProductSnapshot, SubmissionRound } from '../../types/reviewTask'
import type {
  ProductInput,
  SaveProductResponse,
  SellerProductDetail,
  SellerProductListParams,
  SellerProductListResponse,
  SellerProductSummary,
  UploadImagesResponse,
} from '../../types/sellerProduct'
import { imageFileProblem, validateProduct } from '../../utils/productRules'
import { ApiError } from '../apiError'
import { getMockSessionUser } from './authMock'
import { MOCK_CATEGORIES } from './categoryMock'
import { mockDelay } from './mockUtils'
import { enqueueReview, onReviewDecision } from './reviewTaskMock'

const H = 3_600_000
const iso = (offset: number) => new Date(Date.now() + offset).toISOString()
const gradient = (from: string, via: string, to: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='600'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${from}'/><stop offset='.5' stop-color='${via}'/><stop offset='1' stop-color='${to}'/></linearGradient></defs><rect width='800' height='600' fill='url(#g)'/></svg>`,
  )}`
const G1 = gradient('#74dce5', '#c9a3c7', '#f2a07b')
const G2 = gradient('#f2a07b', '#7d8fd6', '#74dce5')
const G3 = gradient('#e6a07e', '#d48fa6', '#5fcbd6')
const G4 = gradient('#1d7f8c', '#0a293d', '#43171d')

const categoryName = (id: string) => MOCK_CATEGORIES.find((c) => c.categoryId === id)?.categoryName ?? 'Chưa phân loại'
const categoryIdOf = (name: string) => MOCK_CATEGORIES.find((c) => c.categoryName === name)?.categoryId ?? ''

/** Người bán gửi kèm hồ sơ cho REVIEW */
function sellerInfo() {
  const user = getMockSessionUser()
  return {
    seller_id: user?.user_id ?? 2,
    name: user?.full_name ?? user?.user_name ?? 'Demo Seller',
    reputation_score: 100,
    approved_products: products.filter((p) => p.status === 'APPROVED').length,
  }
}

function changed(current: ProductSnapshot, next: ProductSnapshot): ProductField[] {
  return (Object.keys(next) as ProductField[]).filter((key) => JSON.stringify(current[key]) !== JSON.stringify(next[key]))
}

function round(no: number, submittedAgo: number, result: SubmissionRound['result'], feedback: string | null = null): SubmissionRound {
  return {
    submission_no: no,
    submitted_at: iso(-submittedAgo),
    result,
    reviewed_at: result === 'PENDING' ? null : iso(-submittedAgo + 4 * H),
    reviewer_name: result === 'PENDING' ? null : 'Trần Minh Anh',
    feedback,
  }
}

let seq = 100
function seed(
  product: ProductSnapshot,
  inventory: 'DIRECT_SALE' | 'CONSIGNMENT',
  status: SellerProductDetail['status'],
  extra: Partial<SellerProductDetail> = {},
): SellerProductDetail {
  seq += 1
  const history = extra.history ?? [round(1, 30 * H, status === 'PENDING_REVIEW' ? 'PENDING' : status === 'APPROVED' ? 'APPROVED' : 'REJECTED')]
  const last = history[history.length - 1]
  return {
    product_id: `SP-${seq}`,
    inventory_type: inventory,
    status,
    category_id: categoryIdOf(product.category),
    product,
    submission_no: last.submission_no,
    submitted_at: last.submitted_at,
    reviewed_at: last.reviewed_at,
    reject_reason: status === 'REJECTED' ? last.feedback : null,
    updated_at: last.reviewed_at ?? last.submitted_at,
    history,
    revision: null,
    locked_reason: null,
    ...extra,
  }
}

const omega: ProductSnapshot = {
  name: 'Omega Seamaster Diver 300M',
  category: 'Đồng hồ',
  brand: 'Omega',
  serial: '87654321',
  quantity: 1,
  condition: 'Đã qua sử dụng, còn 97%',
  description: 'Omega Seamaster Diver 300M mặt xanh, fullbox, sổ bảo hành chính hãng 2023.',
  image_urls: [watchImg, G1, G2],
  price: 98_000_000,
}

let products: SellerProductDetail[] = [
  seed(omega, 'DIRECT_SALE', 'APPROVED', {
    revision: {
      revision_id: 'RV-1',
      status: 'PENDING_REVIEW',
      submitted_at: iso(-3 * H),
      reviewed_at: null,
      reject_reason: null,
      payload: { ...omega, description: `${omega.description} Vừa thay gioăng chống nước 10/2026.`, image_urls: [watchImg, G1, G2, G3] },
      changed_fields: ['description', 'image_urls'],
    },
  }),
  seed(
    {
      name: 'Tranh sơn mài Phố cổ Hà Nội',
      category: 'Tranh nghệ thuật',
      brand: null,
      serial: null,
      quantity: 1,
      condition: null,
      description: 'Tranh sơn mài.',
      image_urls: [G3, G4, G1],
      price: 15_000_000,
    },
    'DIRECT_SALE',
    'REJECTED',
    {
      history: [round(1, 26 * H, 'REJECTED', 'Mô tả quá ngắn: cần nêu kích thước, chất liệu, tác giả và năm sáng tác (25–250 ký tự).')],
    },
  ),
  seed(
    {
      name: 'Figure Gundam RX-78-2 PG Unleashed',
      category: 'Figure & mô hình',
      brand: 'Bandai',
      serial: null,
      quantity: 2,
      condition: 'Mới nguyên seal',
      description: 'Bộ PG Unleashed RX-78-2 tỉ lệ 1/60, hộp nguyên seal, kèm phiếu bảo hành Bandai Spirits.',
      image_urls: [G2, G1, G3],
      price: null,
    },
    'CONSIGNMENT',
    'PENDING_REVIEW',
    { history: [round(1, 4 * H, 'PENDING')] },
  ),
  seed(
    {
      name: 'Hermès Birkin 30 Togo Gold',
      category: 'Túi xách hàng hiệu',
      brand: 'Hermès',
      serial: null,
      quantity: 1,
      condition: 'Như mới, dùng 2 lần',
      description: 'Birkin 30 da Togo màu Gold, khoá vàng, fullset hộp, túi chống bụi và hoá đơn mua tại Paris.',
      image_urls: [birkinImg, G1, G4],
      price: null,
    },
    'CONSIGNMENT',
    'APPROVED',
    // Đang trong phiên đấu giá nên không sửa được (OPEN-12)
    { locked_reason: 'Sản phẩm đang trong phiên đấu giá, không thể chỉnh sửa cho tới khi phiên kết thúc.' },
  ),
  seed(
    {
      name: 'Máy ảnh Hasselblad 500C/M kèm ống Planar 80mm',
      category: 'Máy ảnh & ống kính',
      brand: 'Hasselblad',
      serial: 'UC-6142187',
      quantity: 1,
      condition: 'Đã qua sử dụng, còn 90%, hoạt động tốt',
      description: 'Hasselblad 500C/M sản xuất năm 1982, ống Carl Zeiss Planar 80mm f/2.8 T*, back phim A12, đã bảo dưỡng màn trập năm 2025.',
      image_urls: [G4, G2, G1],
      price: null,
    },
    'CONSIGNMENT',
    'APPROVED',
  ),
  seed(
    {
      name: 'Nhẫn kim cương 1 carat GIA',
      category: 'Trang sức & đá quý',
      brand: null,
      serial: 'GIA-1187234',
      quantity: 1,
      condition: 'Mới',
      description: 'Nhẫn vàng trắng 18K gắn kim cương 1 carat nước F, độ sạch VS1, kèm giấy kiểm định GIA.',
      image_urls: [ringImg, G2, G3],
      price: 185_000_000,
    },
    'DIRECT_SALE',
    'APPROVED',
    {
      revision: {
        revision_id: 'RV-2',
        status: 'REJECTED',
        submitted_at: iso(-20 * H),
        reviewed_at: iso(-18 * H),
        reject_reason: 'Ảnh mới thêm là ảnh minh hoạ trên mạng, không phải ảnh sản phẩm thật.',
        payload: {
          name: 'Nhẫn kim cương 1 carat GIA',
          category: 'Trang sức & đá quý',
          brand: null,
          serial: 'GIA-1187234',
          quantity: 1,
          condition: 'Mới',
          description: 'Nhẫn vàng trắng 18K gắn kim cương 1 carat nước F, độ sạch VS1, kèm giấy kiểm định GIA.',
          image_urls: [ringImg, G2, G3, G4],
          price: 185_000_000,
        },
        changed_fields: ['image_urls'],
      },
    },
  ),
]

// Hồ sơ đang chờ của dữ liệu mẫu cũng phải nằm trong hàng đợi REVIEW
products.forEach((p) => {
  if (p.status === 'PENDING_REVIEW') {
    enqueueReview({
      product_id: p.product_id,
      type: 'CREATE',
      inventory: p.inventory_type,
      submission_no: p.submission_no,
      product: p.product,
      current: null,
      seller: sellerInfo(),
      history: p.history,
      submittedAgo: Date.now() - Date.parse(p.submitted_at),
    })
  } else if (p.revision?.status === 'PENDING_REVIEW') {
    enqueueReview({
      product_id: p.product_id,
      type: 'EDIT',
      inventory: p.inventory_type,
      submission_no: 1,
      product: p.revision.payload,
      current: p.product,
      seller: sellerInfo(),
      history: [],
      submittedAgo: Date.now() - Date.parse(p.revision.submitted_at),
    })
  }
})

// Staff duyệt / không duyệt → cập nhật sản phẩm của Seller
onReviewDecision((event) => {
  products = products.map((p) => {
    if (p.product_id !== event.product_id) return p
    if (event.type === 'EDIT') {
      if (!p.revision) return p
      return event.result === 'APPROVED'
        ? { ...p, product: p.revision.payload, revision: null, updated_at: event.reviewed_at }
        : { ...p, revision: { ...p.revision, status: 'REJECTED', reviewed_at: event.reviewed_at, reject_reason: event.feedback }, updated_at: event.reviewed_at }
    }
    const history = p.history.map((h) =>
      h.submission_no === p.submission_no
        ? { ...h, result: event.result, reviewed_at: event.reviewed_at, reviewer_name: event.reviewer_name, feedback: event.feedback }
        : h,
    )
    return {
      ...p,
      status: event.result,
      reject_reason: event.result === 'REJECTED' ? event.feedback : null,
      reviewed_at: event.reviewed_at,
      updated_at: event.reviewed_at,
      history,
    }
  })
})

/** Cho mock ký gửi: đọc sản phẩm của Seller mà không qua độ trễ mạng */
export function getMockSellerProduct(productId: string): SellerProductDetail | undefined {
  return products.find((p) => p.product_id.toLowerCase() === productId.toLowerCase())
}

/** Cho mock ký gửi: khoá / mở khoá chỉnh sửa khi sản phẩm đang trong quy trình ký gửi */
export function setMockSellerProductLock(productId: string, reason: string | null) {
  products = products.map((p) => (p.product_id === productId ? { ...p, locked_reason: reason } : p))
}

function requireSeller() {
  const user = getMockSessionUser()
  if (!user) throw new ApiError(401, 'Bạn chưa đăng nhập')
  return user
}

function find(productId: string): SellerProductDetail {
  const found = products.find((p) => p.product_id.toLowerCase() === productId.toLowerCase())
  if (!found) throw new ApiError(404, 'Không tìm thấy sản phẩm')
  return found
}

function toSnapshot(input: ProductInput): ProductSnapshot {
  return {
    shipping_weight_grams: input.shipping_weight_grams ?? null,
    shipping_length_cm: input.shipping_length_cm ?? null,
    shipping_width_cm: input.shipping_width_cm ?? null,
    shipping_height_cm: input.shipping_height_cm ?? null,
    name: input.name.trim(),
    category: categoryName(input.category_id),
    brand: input.brand?.trim() || null,
    serial: input.serial?.trim() || null,
    quantity: input.quantity,
    condition: input.condition?.trim() || null,
    description: input.description.trim(),
    image_urls: input.image_urls,
    price: input.inventory_type === 'DIRECT_SALE' ? input.price : null,
  }
}

function validate(input: ProductInput) {
  if (!MOCK_CATEGORIES.some((c) => c.categoryId === input.category_id)) {
    throw new ApiError(422, 'Danh mục không thuộc 15 danh mục của hệ thống.')
  }
  const errors = validateProduct(input, input.image_urls.length)
  const first = Object.values(errors)[0]
  if (first) throw new ApiError(422, first)
}

function toSummary(p: SellerProductDetail): SellerProductSummary {
  return {
    product_id: p.product_id,
    inventory_type: p.inventory_type,
    status: p.status,
    name: p.product.name,
    category_name: p.product.category,
    cover_url: p.product.image_urls[0] ?? null,
    price: p.product.price,
    quantity: p.product.quantity,
    submission_no: p.submission_no,
    updated_at: p.updated_at,
    revision_status: p.revision?.status ?? null,
    locked_reason: p.locked_reason,
    reject_reason: p.reject_reason,
  }
}

export async function listMyProducts(params: SellerProductListParams = {}): Promise<SellerProductListResponse> {
  await mockDelay()
  requireSeller()
  const { page = 1, size = 20 } = params
  const keyword = params.keyword?.trim().toLowerCase() ?? ''
  const rows = products
    .filter((p) => !params.inventory_type || p.inventory_type === params.inventory_type)
    .filter((p) => !params.status || p.status === params.status)
    .filter((p) => !keyword || p.product.name.toLowerCase().includes(keyword))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .map(toSummary)
  return {
    data: rows.slice((page - 1) * size, page * size),
    pagination: { page, size, total_items: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / size)) },
  }
}

export async function getMyProduct(productId: string): Promise<SellerProductDetail> {
  await mockDelay()
  requireSeller()
  return find(productId)
}

export async function uploadProductImages(files: File[]): Promise<UploadImagesResponse> {
  await mockDelay()
  requireSeller()
  const problem = files.map(imageFileProblem).find(Boolean)
  if (problem) throw new ApiError(422, problem)
  return { urls: files.map((file) => URL.createObjectURL(file)) }
}

export async function createProduct(body: ProductInput): Promise<SaveProductResponse> {
  await mockDelay()
  requireSeller()
  validate(body)
  seq += 1
  const now = new Date().toISOString()
  const product: SellerProductDetail = {
    product_id: `SP-${seq}`,
    inventory_type: body.inventory_type,
    status: 'PENDING_REVIEW',
    category_id: body.category_id,
    product: toSnapshot(body),
    submission_no: 1,
    submitted_at: now,
    reviewed_at: null,
    reject_reason: null,
    updated_at: now,
    history: [{ submission_no: 1, submitted_at: now, result: 'PENDING', reviewed_at: null, reviewer_name: null, feedback: null }],
    revision: null,
    locked_reason: null,
  }
  products = [product, ...products]
  enqueueReview({
    product_id: product.product_id,
    type: 'CREATE',
    inventory: product.inventory_type,
    submission_no: 1,
    product: product.product,
    current: null,
    seller: sellerInfo(),
    history: [],
  })
  return { outcome: 'SUBMITTED', product }
}

export async function updateProduct(productId: string, body: ProductInput): Promise<SaveProductResponse> {
  await mockDelay()
  requireSeller()
  const current = find(productId)
  if (current.locked_reason) throw new ApiError(409, current.locked_reason)
  if (body.inventory_type !== current.inventory_type) {
    throw new ApiError(422, 'Không thể chuyển sản phẩm giữa Kho Bày Bán và Kho Ký Gửi. Hãy tạo hồ sơ mới.')
  }
  if (current.status === 'PENDING_REVIEW' || current.revision?.status === 'PENDING_REVIEW') {
    throw new ApiError(409, 'Hồ sơ đang chờ duyệt, chưa thể chỉnh sửa.')
  }
  validate(body)
  const snapshot = toSnapshot(body)
  const now = new Date().toISOString()

  // Hồ sơ thêm mới không đạt: sửa và gửi lại → lượt gửi mới
  if (current.status === 'REJECTED') {
    const submission_no = current.submission_no + 1
    const history: SubmissionRound[] = [
      ...current.history,
      { submission_no, submitted_at: now, result: 'PENDING', reviewed_at: null, reviewer_name: null, feedback: null },
    ]
    const next: SellerProductDetail = {
      ...current,
      status: 'PENDING_REVIEW',
      category_id: body.category_id,
      product: snapshot,
      submission_no,
      submitted_at: now,
      reviewed_at: null,
      reject_reason: null,
      updated_at: now,
      history,
    }
    products = products.map((p) => (p === current ? next : p))
    enqueueReview({
      product_id: next.product_id,
      type: 'CREATE',
      inventory: next.inventory_type,
      submission_no,
      product: snapshot,
      current: null,
      seller: sellerInfo(),
      history,
    })
    return { outcome: 'RESUBMITTED', product: next }
  }

  // Sản phẩm đã duyệt
  const diff = changed(current.product, snapshot)
  if (diff.length === 0) throw new ApiError(400, 'Không có thay đổi nào so với bản đang áp dụng.')
  const direct = current.inventory_type === 'DIRECT_SALE'
  // Kho Bày Bán: giá và số lượng cập nhật ngay, không cần REVIEW (§7.3)
  const instant: ProductField[] = direct ? ['price', 'quantity'] : []
  const live: ProductSnapshot = {
    ...current.product,
    ...(instant.includes('price') ? { price: snapshot.price } : {}),
    ...(instant.includes('quantity') ? { quantity: snapshot.quantity } : {}),
  }
  const contentChanges = diff.filter((field) => !instant.includes(field))

  if (contentChanges.length === 0) {
    const next = { ...current, product: live, updated_at: now }
    products = products.map((p) => (p === current ? next : p))
    return { outcome: 'APPLIED_DIRECTLY', product: next }
  }

  const payload: ProductSnapshot = { ...snapshot, price: live.price, quantity: live.quantity }
  const next: SellerProductDetail = {
    ...current,
    product: live,
    updated_at: now,
    revision: {
      revision_id: `RV-${seq++}`,
      status: 'PENDING_REVIEW',
      submitted_at: now,
      reviewed_at: null,
      reject_reason: null,
      payload,
      changed_fields: contentChanges,
    },
  }
  products = products.map((p) => (p === current ? next : p))
  enqueueReview({
    product_id: next.product_id,
    type: 'EDIT',
    inventory: next.inventory_type,
    submission_no: 1,
    product: payload,
    current: live,
    seller: sellerInfo(),
    history: [],
  })
  return { outcome: 'REVISION_SUBMITTED', product: next }
}
