// Gọi API thật — Kho Seller. Backend dùng /product/* (create_product, {id}, {id}/images, {id}/submit-review, my_products);
// file này giữ nguyên giao diện hàm mà SellerProductFormPage / SellerInventoryPage / SellerProductDetailPage đang dùng
// và chuyển mỗi lời gọi sang đúng các endpoint đó.
import { ApiError } from '../apiError'
import type {
  ProductInput,
  ProductRevision,
  SaveOutcome,
  SaveProductResponse,
  SellerProductDetail,
  SellerProductListParams,
  SellerProductListResponse,
  SellerProductStatus,
  SellerProductSummary,
  UploadImagesResponse,
} from '../../types/sellerProduct'
import type { InventoryType, ProductField, ProductSnapshot } from '../../types/reviewTask'
import { request, toQuery } from './httpClient'
import { list as listCategories } from './categoryApi'

/** Một dòng của GET /product/my_products */
interface BackendListItem {
  product_id: string
  product_name: string
  category_name: string
  price: number
  primary_image_url: string | null
  has_active_auction: boolean
  created_at: string
  review_status: SellerProductStatus | null
  reject_reason: string | null
  sales_channel: InventoryType | null
  total_quantity: number | null
}

/** Body của GET /product/{id} khi người xem là chủ sản phẩm */
interface BackendDetail {
  shippingWeightGrams?: number | null
  shippingLengthCm?: number | null
  shippingWidthCm?: number | null
  shippingHeightCm?: number | null

  productId: string
  categoryId: string
  categoryName: string
  productName: string
  description: string | null
  price: number
  createdAt: string
  brand?: string | null
  conditionNote?: string | null
  images?: { url: string }[]
  totalQuantity?: number | null
  hasActiveAuction?: boolean | null
  /** Hồ sơ ký gửi đang chạy: khoá sửa, chỉ bổ sung số đo đóng gói còn thiếu */
  hasActiveConsignment?: boolean | null
  reviewStatus?: SellerProductStatus | null
  rejectReason?: string | null
  salesChannel?: InventoryType | null
  serialNumber?: string | null
}

const LOCKED_BY_AUCTION = 'Sản phẩm đang trong phiên đấu giá còn hiệu lực nên chưa thể chỉnh sửa.'
const LOCKED_BY_CONSIGNMENT = 'Sản phẩm đang có hồ sơ ký gửi đấu giá nên chưa thể chỉnh sửa. Muốn sửa hãy rút yêu cầu ký gửi trước.'
const enc = encodeURIComponent

// ------------------------------------------------------------------ danh sách / chi tiết

// ------------------------------------------------------------------ bản sửa chờ duyệt
//
// Backend chỉ trả revisionId trong response PUT /product/{id}; GET /product/{id} và my_products vẫn báo APPROVED
// và không cho biết có bản sửa đang chờ (gap trong SELLER_BACKEND_GAPS.md). Frontend ghi nhớ bản sửa đã gửi
// (theo trình duyệt) rồi đối chiếu với GET /product/{id}/review-history: chưa có quyết định = đang chờ duyệt.

interface TrackedRevision {
  revision_id: string
  submitted_at: string
  payload: ProductSnapshot
  changed_fields: ProductField[]
}

const REVISION_KEY = 'luna.seller.pendingRevisions'

function readRevisions(): Record<string, TrackedRevision> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(REVISION_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, TrackedRevision>) : {}
  } catch {
    return {}
  }
}

function writeRevision(productId: string, value: TrackedRevision | null) {
  try {
    const all = readRevisions()
    if (value) all[productId] = value
    else delete all[productId]
    localStorage.setItem(REVISION_KEY, JSON.stringify(all))
  } catch {
    // Không lưu được (chế độ ẩn danh…): chỉ mất nhãn "bản sửa chờ duyệt", bản đang bán không ảnh hưởng
  }
}

/** "REV-001", "1" → 1 để so khớp mã bản sửa giữa các API */
const revisionNo = (id: string | null | undefined) => (id ? Number(String(id).replace(/\D/g, '')) || null : null)

/** Ghép bản sửa đã ghi nhớ với lịch sử thẩm định; đã duyệt thì quên đi */
function resolveRevision(productId: string, history: ReviewHistoryEntry[]): ProductRevision | null {
  const tracked = readRevisions()[productId]
  if (!tracked) return null
  const decision = history.find((entry) => revisionNo(entry.revision_id) === revisionNo(tracked.revision_id))
  if (decision?.decision === 'APPROVED') {
    writeRevision(productId, null)
    return null
  }
  return {
    revision_id: tracked.revision_id,
    status: decision ? 'REJECTED' : 'PENDING_REVIEW',
    submitted_at: tracked.submitted_at,
    reviewed_at: decision?.decided_at ?? null,
    reject_reason: decision?.reason ?? null,
    payload: tracked.payload,
    changed_fields: tracked.changed_fields,
  }
}

const loadHistory = (productId: string) =>
  request<{ data: ReviewHistoryEntry[] }>('GET', `/product/${enc(productId)}/review-history`).then((r) => r.data)

/** Trạng thái bản sửa cho các sản phẩm đã duyệt có bản sửa được ghi nhớ (chỉ gọi lịch sử cho những sản phẩm này) */
async function revisionStatuses(rows: SellerProductSummary[], complete: boolean): Promise<Map<string, ProductRevision['status']>> {
  const tracked = readRevisions()
  const result = new Map<string, ProductRevision['status']>()
  const ids = new Set(rows.map((row) => row.product_id))
  // Danh sách đầy đủ (không lọc từ khoá) mà thiếu sản phẩm (đã xoá) thì bỏ ghi nhớ
  if (complete) Object.keys(tracked).forEach((id) => { if (!ids.has(id)) writeRevision(id, null) })
  await Promise.all(
    rows
      .filter((row) => row.status === 'APPROVED' && tracked[row.product_id])
      .map(async (row) => {
        const history = await loadHistory(row.product_id).catch(() => null)
        const revision = history ? resolveRevision(row.product_id, history) : null
        if (revision) result.set(row.product_id, revision.status)
      }),
  )
  return result
}

/** Form chỉ gửi mã danh mục: tra tên để hiện trong bản so sánh */
const categoryName = (categoryId: string) =>
  listCategories({ status: 'ACTIVE', size: 50 })
    .then((res) => res.items.find((c) => c.categoryId === categoryId)?.categoryName ?? categoryId)
    .catch(() => categoryId)

const SNAPSHOT_FIELDS: ProductField[] = ['name', 'category', 'brand', 'serial', 'quantity', 'condition', 'description', 'price', 'shipping_weight_grams', 'shipping_length_cm', 'shipping_width_cm', 'shipping_height_cm']

function toSummary(item: BackendListItem): SellerProductSummary {
  return {
    product_id: item.product_id,
    inventory_type: item.sales_channel ?? 'DIRECT_SALE',
    status: item.review_status ?? 'APPROVED',
    name: item.product_name,
    category_name: item.category_name,
    cover_url: item.primary_image_url,
    price: item.price,
    quantity: item.total_quantity ?? 0,
    submission_no: 1,
    updated_at: item.created_at,
    revision_status: null,
    locked_reason: item.has_active_auction ? LOCKED_BY_AUCTION : null,
    reject_reason: item.reject_reason,
  }
}

/**
 * GET /product/my_products. Backend chưa lọc theo kho / trạng thái duyệt nên lấy tối đa 100 sản phẩm
 * (theo từ khoá) rồi lọc và phân trang ở đây.
 */
export const listMyProducts = async (params: SellerProductListParams = {}): Promise<SellerProductListResponse> => {
  const res = await request<{ items: BackendListItem[] }>(
    'GET',
    `/product/my_products${toQuery({ keyword: params.keyword, page: 1, size: 100 })}`,
  )
  let rows = res.items.map(toSummary)
  const revisions = await revisionStatuses(rows, !params.keyword && res.items.length < 100)
  rows = rows.map((row) => ({ ...row, revision_status: revisions.get(row.product_id) ?? null }))
  if (params.inventory_type) rows = rows.filter((row) => row.inventory_type === params.inventory_type)
  // Lọc theo trạng thái thực tế: sản phẩm đã duyệt có bản sửa chờ duyệt / bị từ chối nằm ở nhóm đó
  if (params.status) rows = rows.filter((row) => (row.revision_status ?? row.status) === params.status)
  const size = params.size ?? 20
  const page = params.page ?? 1
  return {
    data: rows.slice((page - 1) * size, page * size),
    pagination: { page, size, total_items: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / size)) },
  }
}

function toDetail(d: BackendDetail): SellerProductDetail {
  const status = d.reviewStatus ?? 'APPROVED'
  const imageUrls = (d.images ?? []).map((image) => image.url)
  return {
    product_id: String(d.productId),
    inventory_type: d.salesChannel ?? 'DIRECT_SALE',
    status,
    category_id: d.categoryId,
    submission_no: 1,
    updated_at: d.createdAt,
    locked_reason: d.hasActiveAuction ? LOCKED_BY_AUCTION : d.hasActiveConsignment ? LOCKED_BY_CONSIGNMENT : null,
    product: {
      name: d.productName,
      category: d.categoryName,
      brand: d.brand ?? null,
      serial: d.serialNumber ?? null,
      shipping_weight_grams: d.shippingWeightGrams ?? null,
      shipping_length_cm: d.shippingLengthCm ?? null,
      shipping_width_cm: d.shippingWidthCm ?? null,
      shipping_height_cm: d.shippingHeightCm ?? null,

      quantity: d.totalQuantity ?? 0,
      condition: d.conditionNote ?? null,
      description: d.description ?? '',
      image_urls: imageUrls,
      price: d.price,
    },
    submitted_at: d.createdAt,
    reviewed_at: null,
    reject_reason: d.rejectReason ?? null,
    history: [],
    revision: null,
  }
}

const loadDetail = (productId: string) => request<BackendDetail>('GET', `/product/${enc(productId)}`)

interface ReviewHistoryEntry {
  decision: 'APPROVED' | 'REJECTED'
  reason: string | null
  reviewer: string
  decided_at: string
  submitted_at: string | null
  revision_id: string | null
}

export const getMyProduct = async (productId: string): Promise<SellerProductDetail> => {
  const [detail, history] = await Promise.all([loadDetail(productId), loadHistory(productId)])
  const result = toDetail(detail)
  if (result.status === 'APPROVED') result.revision = resolveRevision(productId, history)
  const lastProductDecision = history.find((entry) => entry.revision_id === null)
  result.reviewed_at = lastProductDecision?.decided_at ?? null
  result.history = history.slice().reverse().map((entry, index) => ({
    submission_no: index + 1,
    submitted_at: entry.submitted_at ?? entry.decided_at,
    result: entry.decision,
    reviewed_at: entry.decided_at,
    reviewer_name: entry.reviewer,
    feedback: entry.reason,
  }))
  return result
}

// ------------------------------------------------------------------ ảnh

/** File chọn trong form, chờ gửi lên sau khi sản phẩm đã có id (backend: POST /product/{id}/images). */
const pendingFiles = new Map<string, File>()

/**
 * Backend nhận ảnh theo từng sản phẩm nên chưa tải lên ngay: giữ file và trả URL tạm.
 * Ảnh được gửi thật trong createProduct / updateProduct, theo đúng thứ tự (ảnh đầu là ảnh chính).
 */
export const uploadProductImages = async (files: File[]): Promise<UploadImagesResponse> => {
  const urls = files.map((file) => {
    const url = URL.createObjectURL(file)
    pendingFiles.set(url, file)
    return url
  })
  return { urls }
}

function takePending(urls: string[]): File[] {
  return urls.filter((url) => pendingFiles.has(url)).map((url) => pendingFiles.get(url) as File)
}

function releasePending(urls: string[]) {
  urls.forEach((url) => {
    if (pendingFiles.delete(url)) URL.revokeObjectURL(url)
  })
}

/** Ảnh cho bản sửa của sản phẩm đã duyệt: chỉ lưu file và trả URL, không đổi bộ ảnh đang bán */
async function stageRevisionImages(productId: string, files: File[]): Promise<string[]> {
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  const res = await request<{ image_urls: string[] }>('POST', `/product/${enc(productId)}/revision-images`, form)
  return res.image_urls
}

async function sendImages(productId: string, urls: string[]) {
  const files = takePending(urls)
  if (files.length === 0) return
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  await request('POST', `/product/${enc(productId)}/images`, form)
}

// ------------------------------------------------------------------ tạo / sửa

function toBackendBody(body: ProductInput) {
  return {
    categoryId: body.category_id,
    productName: body.name,
    productCondition: body.condition ?? undefined,
    productBranch: body.brand ?? undefined,
    description: body.description,
    price: body.price,
    totalQuantity: body.quantity,
    salesChannel: body.inventory_type,
    serialNumber: body.serial ?? undefined,
    shippingWeightGrams: body.shipping_weight_grams ?? undefined,
    shippingLengthCm: body.shipping_length_cm ?? undefined,
    shippingWidthCm: body.shipping_width_cm ?? undefined,
    shippingHeightCm: body.shipping_height_cm ?? undefined,

  }
}

/**
 * Tạo sản phẩm (DRAFT) → tải ảnh → nộp duyệt (submit-review). Nếu bước sau lỗi thì xoá bản nháp vừa tạo
 * để lần gửi lại không sinh sản phẩm trùng.
 */
export const createProduct = async (body: ProductInput): Promise<SaveProductResponse> => {
  const created = await request<{ productId: string }>('POST', '/product/create_product', toBackendBody(body))
  const productId = String(created.productId)
  try {
    await sendImages(productId, body.image_urls)
    await request('POST', `/product/${enc(productId)}/submit-review`)
  } catch (cause) {
    await request('DELETE', `/product/${enc(productId)}`).catch(() => undefined)
    throw cause
  } finally {
    releasePending(body.image_urls)
  }
  return { outcome: 'SUBMITTED', product: await getMyProduct(productId) }
}

/**
 * Sửa sản phẩm:
 * - DRAFT / REJECTED: sửa trực tiếp, tải thêm ảnh rồi nộp (lại) → SUBMITTED / RESUBMITTED;
 * - APPROVED (v0.8 mục 3.4): giá và số lượng áp dụng ngay (APPLIED_DIRECTLY); đổi nội dung hoặc ảnh thì backend tạo bản sửa
 *   chờ REVIEW duyệt, bản đang bán không đổi (REVISION_SUBMITTED). Ảnh mới tải qua /revision-images rồi gửi cả bộ ảnh trong image_urls
 *   (bỏ ảnh nào thì không gửi URL đó).
 * Sản phẩm đang ký gửi thì backend khoá sửa (409).
 */
export const updateProduct = async (productId: string, body: ProductInput): Promise<SaveProductResponse> => {
  const current = await loadDetail(productId)
  const review = current.reviewStatus ?? 'APPROVED'
  const keptUrls = new Set(body.image_urls)
  if (review !== 'APPROVED' && (current.images ?? []).some((image) => !keptUrls.has(image.url))) {
    throw new ApiError(400, 'Chưa hỗ trợ xoá ảnh của bản nháp đã tải lên. Hãy giữ lại các ảnh hiện có và chỉ thêm ảnh mới.')
  }
  const newFiles = takePending(body.image_urls)

  let outcome: SaveOutcome
  try {
    let imageUrls: string[] | undefined
    if (review === 'APPROVED') {
      // Ảnh mới: tải lên dạng ảnh chờ duyệt, giữ đúng thứ tự trong form; ảnh đổi chỉ áp dụng khi REVIEW duyệt bản sửa
      const staged = newFiles.length > 0 ? await stageRevisionImages(productId, newFiles) : []
      let next = 0
      imageUrls = body.image_urls.map((u) => (pendingFiles.has(u) ? staged[next++] : u))
      const unchanged = imageUrls.length === (current.images ?? []).length && imageUrls.every((u, i) => u === current.images?.[i]?.url)
      if (unchanged) imageUrls = undefined
    }
    const saved = await request<{ revisionId?: string | null }>('PUT', `/product/${enc(productId)}`, { ...toBackendBody(body), imageUrls })
    if (review === 'APPROVED') {
      // Không có revisionId: chỉ đổi giá / số lượng, đã áp dụng ngay
      outcome = saved?.revisionId ? 'REVISION_SUBMITTED' : 'APPLIED_DIRECTLY'
      if (saved?.revisionId) {
        const before = toDetail(current).product
        const payload: ProductSnapshot = {
          ...before,
          name: body.name,
          category: body.category_id === current.categoryId ? before.category : await categoryName(body.category_id),
          brand: body.brand,
          serial: body.serial,
          shipping_weight_grams: body.shipping_weight_grams ?? before.shipping_weight_grams,
          shipping_length_cm: body.shipping_length_cm ?? before.shipping_length_cm,
          shipping_width_cm: body.shipping_width_cm ?? before.shipping_width_cm,
          shipping_height_cm: body.shipping_height_cm ?? before.shipping_height_cm,

          quantity: body.quantity,
          condition: body.condition,
          description: body.description,
          price: body.price,
        }
        const changed = SNAPSHOT_FIELDS.filter((field) => JSON.stringify(before[field] ?? null) !== JSON.stringify(payload[field] ?? null))
        writeRevision(productId, { revision_id: String(saved.revisionId), submitted_at: new Date().toISOString(), payload, changed_fields: changed })
      }
    } else {
      await sendImages(productId, body.image_urls)
      await request('POST', `/product/${enc(productId)}/submit-review`)
      outcome = review === 'REJECTED' ? 'RESUBMITTED' : 'SUBMITTED'
    }
  } finally {
    releasePending(body.image_urls)
  }
  return { outcome, product: await getMyProduct(productId) }
}
