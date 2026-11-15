// Gọi API thật — Kho Seller. Backend dùng /product/* (create_product, {id}, {id}/images, {id}/submit-review, my_products);
// file này giữ nguyên giao diện hàm mà SellerProductFormPage / SellerInventoryPage / SellerProductDetailPage đang dùng
// và chuyển mỗi lời gọi sang đúng các endpoint đó.
import { ApiError } from '../apiError'
import type {
  ProductInput,
  SaveOutcome,
  SaveProductResponse,
  SellerProductDetail,
  SellerProductListParams,
  SellerProductListResponse,
  SellerProductStatus,
  SellerProductSummary,
  UploadImagesResponse,
} from '../../types/sellerProduct'
import type { InventoryType } from '../../types/reviewTask'
import { request, toQuery } from './httpClient'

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
  reviewStatus?: SellerProductStatus | null
  rejectReason?: string | null
  salesChannel?: InventoryType | null
  serialNumber?: string | null
}

const LOCKED_BY_AUCTION = 'Sản phẩm đang trong phiên đấu giá còn hiệu lực nên chưa thể chỉnh sửa.'
const enc = encodeURIComponent

// ------------------------------------------------------------------ danh sách / chi tiết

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
  if (params.inventory_type) rows = rows.filter((row) => row.inventory_type === params.inventory_type)
  if (params.status) rows = rows.filter((row) => row.status === params.status)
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
    locked_reason: d.hasActiveAuction ? LOCKED_BY_AUCTION : null,
    product: {
      name: d.productName,
      category: d.categoryName,
      brand: d.brand ?? null,
      serial: d.serialNumber ?? null,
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
  const [detail, history] = await Promise.all([
    loadDetail(productId),
    request<{ data: ReviewHistoryEntry[] }>('GET', `/product/${enc(productId)}/review-history`),
  ])
  const result = toDetail(detail)
  const lastProductDecision = history.data.find((entry) => entry.revision_id === null)
  result.reviewed_at = lastProductDecision?.decided_at ?? null
  result.history = history.data.slice().reverse().map((entry, index) => ({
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
 * - APPROVED: backend tạo bản sửa chờ duyệt, bản đang bán không đổi → REVISION_SUBMITTED.
 * Backend chưa có API xoá ảnh và không cho đổi ảnh của sản phẩm đã duyệt, nên các trường hợp đó báo lỗi rõ ràng.
 */
export const updateProduct = async (productId: string, body: ProductInput): Promise<SaveProductResponse> => {
  const current = await loadDetail(productId)
  const review = current.reviewStatus ?? 'APPROVED'
  const keptUrls = new Set(body.image_urls)
  if ((current.images ?? []).some((image) => !keptUrls.has(image.url))) {
    throw new ApiError(400, 'Chưa hỗ trợ xoá ảnh đã tải lên. Hãy giữ lại các ảnh hiện có và chỉ thêm ảnh mới.')
  }
  const newFiles = takePending(body.image_urls)
  if (review === 'APPROVED' && newFiles.length > 0) {
    throw new ApiError(409, 'Chưa hỗ trợ đổi ảnh của sản phẩm đã duyệt.')
  }

  let outcome: SaveOutcome
  try {
    await request('PUT', `/product/${enc(productId)}`, toBackendBody(body))
    if (review === 'APPROVED') {
      outcome = 'REVISION_SUBMITTED'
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
