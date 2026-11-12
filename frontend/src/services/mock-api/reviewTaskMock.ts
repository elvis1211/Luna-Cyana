// MOCK API — Hàng đợi REVIEW và kiểm duyệt sản phẩm (dùng khi VITE_USE_MOCK_API=true)
// Giả lập: claim nguyên tử, lease 2 giờ tính từ lúc claim, job TaskLeaseExpiry, giới hạn task đang giữ,
// chặn assignee cũ khi hết lease, FIFO theo created_at.
import birkinImg from '../../assets/guest/hermes-himalaya-birkin.jpg'
import watchImg from '../../assets/guest/atlantic-swiss-at-52780.jpg'
import ringImg from '../../assets/guest/diamond-ring.jpg'
import type {
  CriterionKey,
  ProductField,
  ProductSnapshot,
  ReviewHistoryItem,
  ReviewHistoryParams,
  ReviewHistoryResponse,
  ReviewQueueParams,
  ReviewQueueResponse,
  ReviewQueueTask,
  ReviewRequestDetail,
  ReviewRequestSummary,
  StaffTask,
} from '../../types/reviewTask'
import { lockedCriteriaFor } from '../../utils/reviewCriteria'
import { ApiError } from '../apiError'
import { getMockSessionUser } from './authMock'
import { mockDelay } from './mockUtils'

// Cấu hình (Đặc tả bàn giao Dev §7): task.lease_h=2, task.max_in_progress=1 [ĐỀ XUẤT]
const LEASE_MS = 2 * 3_600_000
const MAX_IN_PROGRESS = 1
/** Hạn kiểm duyệt của yêu cầu (SLA) chưa chốt (OPEN-07): mock dùng 24 giờ kể từ lúc gửi */
const SLA_MS = 24 * 3_600_000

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

interface MockRequest {
  summary: ReviewRequestSummary
  product: ProductSnapshot
  current_version: ProductSnapshot | null
  reject_reason: string | null
  reviewed_at: string | null
  seller: ReviewRequestDetail['seller']
  history: ReviewRequestDetail['history']
  task: StaffTask
  /** Staff đã quyết định hồ sơ (cho Dashboard cá nhân / Lịch sử duyệt) */
  reviewer_id: number | string | null
  /** Trường bị đổi, chốt tại lúc quyết định (sau khi duyệt EDIT thì bản đang áp dụng = bản sửa nên không so được nữa) */
  decided_changes?: ProductField[]
}

function changedFields(current: ProductSnapshot | null, next: ProductSnapshot): ProductField[] {
  if (!current) return []
  return (Object.keys(next) as ProductField[]).filter((key) => JSON.stringify(current[key]) !== JSON.stringify(next[key]))
}

function make(
  request_id: string,
  opts: {
    product_id?: string
    type: 'CREATE' | 'EDIT'
    inventory: 'DIRECT_SALE' | 'CONSIGNMENT'
    submittedAgo: number
    submission_no?: number
    product: ProductSnapshot
    current?: ProductSnapshot
    seller: ReviewRequestDetail['seller']
    history?: ReviewRequestDetail['history']
    assignee?: { id: number; name: string; leaseLeft: number }
  },
): MockRequest {
  const submitted = Date.now() - opts.submittedAgo
  const submission_no = opts.submission_no ?? 1
  const claimedAt = opts.assignee ? Date.now() - (LEASE_MS - opts.assignee.leaseLeft) : null
  return {
    summary: {
      request_id,
      product_id: opts.product_id ?? `PRD-${request_id.replace(/^REV-/, '')}`,
      type: opts.type,
      status: opts.assignee ? 'IN_REVIEW' : 'PENDING_REVIEW',
      submission_no,
      product_name: opts.product.name,
      category: opts.product.category,
      inventory_type: opts.inventory,
      seller_name: opts.seller?.name ?? null,
      cover_url: opts.product.image_urls[0] ?? null,
      submitted_at: new Date(submitted).toISOString(),
      sla_due_at: new Date(submitted + SLA_MS).toISOString(),
    },
    product: opts.product,
    current_version: opts.current ?? null,
    reject_reason: null,
    reviewed_at: null,
    seller: opts.seller,
    history: [
      ...(opts.history ?? []),
      { submission_no, submitted_at: new Date(submitted).toISOString(), result: 'PENDING', reviewed_at: null, reviewer_name: null, feedback: null },
    ],
    task: {
      task_id: `TSK-${request_id.replace(/^REV-/, '')}`,
      task_type: 'PRODUCT_REVIEW',
      ref_id: request_id,
      queue: 'REVIEW',
      status: opts.assignee ? 'IN_PROGRESS' : 'OPEN',
      assignee_id: opts.assignee?.id ?? null,
      assignee_name: opts.assignee?.name ?? null,
      claimed_at: claimedAt ? new Date(claimedAt).toISOString() : null,
      lease_expires_at: claimedAt ? new Date(claimedAt + LEASE_MS).toISOString() : null,
      created_at: new Date(submitted).toISOString(),
    },
    reviewer_id: null,
  }
}

/** Hồ sơ mẫu đã được chính staff demo (id 3) quyết định — cho Dashboard cá nhân và Lịch sử duyệt */
function decided(r: MockRequest, result: 'APPROVED' | 'REJECTED', decidedAgo: number, feedback: string | null = null): MockRequest {
  const at = new Date(Date.now() - decidedAgo).toISOString()
  return {
    ...r,
    decided_changes: changedFields(r.current_version, r.product),
    summary: { ...r.summary, status: result },
    reject_reason: feedback,
    reviewed_at: at,
    current_version: result === 'APPROVED' && r.summary.type === 'EDIT' ? r.product : r.current_version,
    history: r.history.map((h) =>
      h.submission_no === r.summary.submission_no ? { ...h, result, reviewed_at: at, reviewer_name: 'Trần Nhật Minh', feedback } : h,
    ),
    task: { ...r.task, status: 'DONE', assignee_id: 3, assignee_name: 'Trần Nhật Minh', claimed_at: at, lease_expires_at: null },
    reviewer_id: 3,
  }
}

const rolexCurrent: ProductSnapshot = {
  name: 'Rolex Submariner Date 126610LN',
  category: 'Đồng hồ',
  brand: 'Rolex',
  serial: '7Z4K91X2',
  quantity: 1,
  condition: 'Đã qua sử dụng, còn 95%',
  description: 'Rolex Submariner Date 126610LN, fullbox, sổ bảo hành 2022.',
  image_urls: [watchImg, G1, G2],
  price: 285_000_000,
}

let requests: MockRequest[] = [
  make('REV-2026-884', {
    type: 'CREATE',
    inventory: 'DIRECT_SALE',
    submittedAgo: 30 * H,
    submission_no: 2,
    product: {
      name: 'Bình hoa lam triều Lê',
      category: 'Đồ cổ',
      brand: 'Lò gốm Chu Đậu',
      serial: null,
      quantity: 1,
      condition: 'Nguyên bản 95%, men rạn tự nhiên',
      description: 'Bình gốm hoa lam thời Lê sơ, dáng vò, thân vẽ hoa sen dây. Đã bổ sung ảnh cận đáy bình và dấu triện.',
      image_urls: [G4, G1, G2, G3],
      price: 4_250_000,
    },
    seller: { seller_id: 'USR-0005', name: 'Lê Khang', reputation_score: 92, approved_products: 42 },
    history: [
      {
        submission_no: 1,
        submitted_at: iso(-54 * H),
        result: 'REJECTED',
        reviewed_at: iso(-48 * H),
        reviewer_name: 'Trần Minh Anh',
        feedback: 'Ảnh chưa thể hiện rõ đáy bình và dấu triện; vui lòng bổ sung ảnh cận cảnh.',
      },
    ],
  }),
  make('REV-2026-885', {
    type: 'CREATE',
    inventory: 'CONSIGNMENT',
    submittedAgo: 20 * H,
    product: {
      name: 'Tượng đồng Quan Âm thời Mạc',
      category: 'Đồ cổ',
      brand: null,
      serial: null,
      quantity: 1,
      condition: 'Nguyên vẹn 90%, có vết xước nhẹ ở đế, không hàn vá',
      description:
        'Tượng Quan Âm đúc đồng nguyên khối thời Mạc, cao 42 cm, tư thế ngồi thiền trên đài sen. Seller cung cấp giấy chứng nhận nguồn gốc.',
      image_urls: [G3, G2, G1, G4],
      price: null,
    },
    seller: { seller_id: 'USR-0006', name: 'Cổ vật Thăng Long', reputation_score: 100, approved_products: 18 },
  }),
  make('REV-2026-886', {
    type: 'EDIT',
    inventory: 'DIRECT_SALE',
    submittedAgo: 8 * H,
    current: rolexCurrent,
    product: {
      ...rolexCurrent,
      description: 'Rolex Submariner Date 126610LN, fullbox, sổ bảo hành 2022. Vừa bảo dưỡng chính hãng tháng 10/2026, kèm hoá đơn.',
      image_urls: [watchImg, G1, G2, G3],
      price: 279_000_000,
    },
    seller: { seller_id: 'USR-0007', name: 'Watch House Sài Gòn', reputation_score: 88, approved_products: 64 },
  }),
  make('REV-2026-887', {
    type: 'CREATE',
    inventory: 'CONSIGNMENT',
    submittedAgo: 6 * H,
    product: {
      name: 'Máy ảnh Leica M3 năm 1958',
      category: 'Máy ảnh & ống kính',
      brand: 'Leica',
      serial: '1012345',
      quantity: 1,
      condition: 'Hoạt động tốt, ống kính có mốc nhẹ',
      description: 'Leica M3 double stroke, kèm ống Summicron 50mm f/2. Đã test màn trập ở mọi tốc độ.',
      image_urls: [G2, G4, G1],
      price: null,
    },
    seller: { seller_id: 'USR-0008', name: 'Phạm Quốc Bảo', reputation_score: 76, approved_products: 5 },
    // Đồng nghiệp đang giữ task: staff khác chỉ xem (§16)
    assignee: { id: 5, name: 'Trần Minh Anh', leaseLeft: 52 * 60_000 },
  }),
  make('REV-2026-890', {
    type: 'CREATE',
    inventory: 'DIRECT_SALE',
    submittedAgo: 2 * H,
    product: {
      name: 'Hermès Birkin 25 Himalaya',
      category: 'Túi xách hàng hiệu',
      brand: 'Hermès',
      serial: null,
      quantity: 1,
      condition: null,
      description: 'Túi Hermès Birkin 25 da cá sấu Niloticus Himalaya, khoá vàng trắng, fullset hộp và hoá đơn.',
      image_urls: [birkinImg, G1, G3],
      price: 5_200_000_000,
    },
    seller: { seller_id: 'USR-0009', name: 'Luxury Vault', reputation_score: 97, approved_products: 120 },
  }),
  make('REV-2026-892', {
    type: 'CREATE',
    inventory: 'CONSIGNMENT',
    submittedAgo: 1 * H,
    product: {
      name: 'Nhẫn kim cương Blue Nile 2.5 carat',
      category: 'Trang sức & đá quý',
      brand: null,
      serial: 'GIA-2215893',
      quantity: 1,
      condition: 'Như mới, chưa qua sử dụng',
      description: 'Nhẫn bạch kim gắn kim cương 2.5 carat nước D, kèm giấy kiểm định GIA.',
      image_urls: [ringImg, G2, G3, G4, G1],
      price: null,
    },
    seller: { seller_id: 'USR-0010', name: 'Diamond Atelier', reputation_score: null, approved_products: 0 },
  }),
]

// ── Liên kết với mock Kho Seller: Seller gửi duyệt → vào hàng đợi; Staff quyết định → báo lại Seller ──

export interface ReviewDecisionEvent {
  product_id: string
  type: 'CREATE' | 'EDIT'
  result: 'APPROVED' | 'REJECTED'
  feedback: string | null
  reviewer_name: string
  reviewed_at: string
}

const decisionListeners: ((event: ReviewDecisionEvent) => void)[] = []

/** Mock Kho Seller đăng ký để nhận kết quả duyệt */
export function onReviewDecision(listener: (event: ReviewDecisionEvent) => void) {
  decisionListeners.push(listener)
}

let requestSeq = 900

/** Mock Kho Seller gọi khi Seller gửi duyệt (thêm mới, gửi lại, hoặc bản sửa). Trả request_id. */
export function enqueueReview(input: {
  product_id: string
  type: 'CREATE' | 'EDIT'
  inventory: 'DIRECT_SALE' | 'CONSIGNMENT'
  submission_no: number
  product: ProductSnapshot
  current: ProductSnapshot | null
  seller: ReviewRequestDetail['seller']
  history: ReviewRequestDetail['history']
  submittedAgo?: number
}): string {
  requestSeq += 1
  const request_id = `REV-2026-${requestSeq}`
  const created = make(request_id, {
    product_id: input.product_id,
    type: input.type,
    inventory: input.inventory,
    submittedAgo: input.submittedAgo ?? 0,
    submission_no: input.submission_no,
    product: input.product,
    current: input.current ?? undefined,
    seller: input.seller,
    // Lịch sử truyền vào không gồm lượt hiện tại; make() tự thêm lượt PENDING
    history: input.history.filter((h) => h.submission_no !== input.submission_no),
  })
  // Gỡ yêu cầu cũ còn treo của cùng sản phẩm (nếu có) để mỗi sản phẩm chỉ có một hồ sơ chờ duyệt
  requests = requests.filter((r) => !(r.summary.product_id === input.product_id && r.task.status !== 'DONE'))
  requests = [...requests, created]
  return request_id
}

const patek: ProductSnapshot = {
  name: 'Đồng hồ Patek Philippe Grandmaster Chime 6300G',
  category: 'Đồng hồ',
  brand: 'Patek Philippe',
  serial: '6300G-010',
  quantity: 1,
  condition: 'Như mới, fullset hộp và giấy chứng nhận',
  description: 'Bộ chuyển động Caliber 300 GS AL 36-750 QIS FUS IRM. 20 biến chứng cơ khí phức tạp, vỏ xoay đảo mặt, vàng trắng chạm khắc thủ công.',
  image_urls: [watchImg, G4, G1],
  price: 78_500_000,
}

// Hồ sơ chính staff demo đang giữ: còn 01:42:10 lease (đã thẩm định 17:50)
requests.push(
  make('REV-2026-889', {
    type: 'CREATE',
    inventory: 'DIRECT_SALE',
    submittedAgo: 3 * H,
    product: patek,
    seller: { seller_id: 'USR-9921', name: 'Hoàng Gia Bảo', reputation_score: 98, approved_products: 37 },
    assignee: { id: 3, name: 'Trần Nhật Minh', leaseLeft: (1 * 3600 + 42 * 60 + 10) * 1000 },
  }),
)

const DONE_SEEDS: {
  id: string
  name: string
  category: string
  brand: string | null
  inventory: 'DIRECT_SALE' | 'CONSIGNMENT'
  type: 'CREATE' | 'EDIT'
  seller: { id: string; name: string }
  result: 'APPROVED' | 'REJECTED'
  feedback?: string
  /** Phút trước lúc hiện tại */
  ago: number
  img: string
  edit?: Partial<ProductSnapshot>
}[] = [
  { id: 'REV-2026-882', name: 'Tranh sơn mài Nguyễn Gia Trí', category: 'Tranh nghệ thuật', brand: 'Kiệt tác Hoàng hôn Tây Hồ (1939)', inventory: 'CONSIGNMENT', type: 'CREATE', seller: { id: 'USR-8142', name: 'Phạm Văn Cương' }, result: 'APPROVED', ago: 25, img: G3 },
  { id: 'REV-2026-879', name: 'Bình gốm thời Minh chạm lam', category: 'Đồ cổ', brand: 'Niên hiệu Vĩnh Lạc Đế', inventory: 'CONSIGNMENT', type: 'EDIT', seller: { id: 'USR-3199', name: 'Lâm Thế Dũng' }, result: 'REJECTED', feedback: 'Thiếu chứng chỉ xuất xứ cho bản mô tả mới.', ago: 120, img: G4, edit: { description: 'Bình gốm thời Minh chạm lam, niên hiệu Vĩnh Lạc, bổ sung thông tin xuất xứ.' } },
  { id: 'REV-2026-871', name: 'Vòng ngọc bích Jadeite A-Grade', category: 'Trang sức & đá quý', brand: 'Chứng chỉ GIA Myanmar tự nhiên', inventory: 'DIRECT_SALE', type: 'EDIT', seller: { id: 'USR-7820', name: 'Võ Thị Thu Hằng' }, result: 'APPROVED', ago: 220, img: ringImg, edit: { image_urls: [ringImg, G1, G2, G3] } },
  { id: 'REV-2026-865', name: 'Đồng hồ Rolex Daytona Platinum', category: 'Đồng hồ', brand: 'Ice Blue Dial Ref. 126506', inventory: 'DIRECT_SALE', type: 'CREATE', seller: { id: 'USR-4519', name: 'Đỗ Minh Khang' }, result: 'APPROVED', ago: 290, img: watchImg },
]
const EXTRA_NAMES = [
  'Túi Chanel Classic Flap Medium', 'Nhẫn Cartier Love vàng hồng', 'Sneaker Nike Air Jordan 1 Chicago 1985', 'Thẻ Pokémon Charizard 1st Edition PSA 9',
  'Mô hình LEGO Millennium Falcon 75192', 'Máy ảnh Leica Q2 Monochrom', 'Đàn guitar Gibson Les Paul 1959 Reissue', 'Nước hoa Clive Christian No.1',
  'Laptop MacBook Pro M3 Max bản giới hạn', 'Đồng hồ Omega Speedmaster Moonwatch', 'Tượng gỗ trầm hương Di Lặc', 'Figure Hot Toys Iron Man Mark LXXXV',
  'Túi Louis Vuitton Capucines MM', 'Xe mô hình Ferrari 250 GTO tỉ lệ 1:8',
]
EXTRA_NAMES.forEach((name, i) =>
  DONE_SEEDS.push({
    id: `REV-2026-${850 - i}`,
    name,
    category: 'Đồ sưu tầm',
    brand: null,
    inventory: i % 2 ? 'CONSIGNMENT' : 'DIRECT_SALE',
    type: 'CREATE',
    seller: { id: `USR-${5000 + i * 37}`, name: ['Nguyễn An', 'Trần Bình', 'Lê Chi', 'Phạm Dung'][i % 4] },
    result: i % 5 === 3 ? 'REJECTED' : 'APPROVED',
    feedback: i % 5 === 3 ? 'Ảnh chưa thể hiện rõ sản phẩm thật.' : undefined,
    ago: 300 + i * 12,
    img: [G1, G2, G3, G4][i % 4],
  }),
)

DONE_SEEDS.forEach((d) => {
  const product: ProductSnapshot = {
    name: d.name,
    category: d.category,
    brand: d.brand,
    serial: null,
    quantity: 1,
    condition: d.inventory === 'CONSIGNMENT' ? 'Đã qua sử dụng, còn tốt' : null,
    description: `${d.name}. Hồ sơ mẫu đã được kiểm duyệt.`,
    image_urls: [d.img, G1, G2],
    price: d.inventory === 'DIRECT_SALE' ? 50_000_000 : null,
  }
  const base = make(d.id, {
    type: d.type,
    inventory: d.inventory,
    submittedAgo: (d.ago + 90) * 60_000,
    product: d.edit ? { ...product, ...d.edit } : product,
    current: d.edit ? product : undefined,
    seller: { seller_id: d.seller.id, name: d.seller.name, reputation_score: 90, approved_products: 12 },
  })
  requests.push(decided(base, d.result, d.ago * 60_000, d.feedback ?? null))
})

function me() {
  const user = getMockSessionUser()
  if (!user) throw new ApiError(401, 'Bạn chưa đăng nhập')
  return user
}

/** Giả lập job TaskLeaseExpiry: lease quá hạn → task về OPEN */
function expireLeases() {
  const now = Date.now()
  requests = requests.map((r) =>
    r.task.status === 'IN_PROGRESS' && r.task.lease_expires_at && Date.parse(r.task.lease_expires_at) <= now
      ? {
          ...r,
          summary: { ...r.summary, status: 'PENDING_REVIEW' },
          task: { ...r.task, status: 'OPEN', assignee_id: null, assignee_name: null, claimed_at: null, lease_expires_at: null },
        }
      : r,
  )
}

function findByRequest(requestId: string): MockRequest {
  const found = requests.find((r) => r.summary.request_id.toLowerCase() === requestId.toLowerCase())
  if (!found) throw new ApiError(404, 'Không tìm thấy hồ sơ kiểm duyệt')
  return found
}

function findByTask(taskId: string): MockRequest {
  const found = requests.find((r) => r.task.task_id.toLowerCase() === taskId.toLowerCase())
  if (!found) throw new ApiError(404, 'Không tìm thấy task')
  return found
}

function update(target: MockRequest, next: MockRequest) {
  requests = requests.map((r) => (r === target ? next : r))
}

function toDetail(r: MockRequest): ReviewRequestDetail {
  const changed = r.summary.type === 'EDIT' ? changedFields(r.current_version, r.product) : []
  const locked: CriterionKey[] = r.summary.type === 'EDIT' ? lockedCriteriaFor(r.summary.inventory_type, changed) : []
  return {
    ...r.summary,
    product: r.product,
    current_version: r.current_version,
    changed_fields: changed,
    locked_criteria: locked,
    reject_reason: r.reject_reason,
    reviewed_at: r.reviewed_at,
    seller: r.seller,
    history: r.history,
    task: r.task,
  }
}

/** Assignee hiện tại + lease còn hạn; ngược lại 403 như backend (BR-TASK-02) */
function requireHolder(r: MockRequest) {
  const user = me()
  if (r.task.status === 'DONE') throw new ApiError(409, 'Hồ sơ đã được xử lý')
  if (r.task.status !== 'IN_PROGRESS' || String(r.task.assignee_id) !== String(user.user_id)) {
    throw new ApiError(403, 'Bạn không còn giữ quyền xử lý hồ sơ này (task chưa được nhận hoặc lease đã hết hạn).')
  }
  return user
}

export async function listReviewTasks(params: ReviewQueueParams): Promise<ReviewQueueResponse> {
  await mockDelay()
  me()
  expireLeases()
  const { page = 1, size = 20 } = params
  if (page < 1 || size < 1 || size > 100) throw new ApiError(400, 'Tham số phân trang không hợp lệ')
  const keyword = params.keyword?.trim().toLowerCase() ?? ''
  const rows: ReviewQueueTask[] = requests
    .filter((r) => r.task.status === params.status)
    .filter((r) => !params.inventory_type || r.summary.inventory_type === params.inventory_type)
    .filter((r) => !params.request_type || r.summary.type === params.request_type)
    .filter(
      (r) =>
        !keyword ||
        r.summary.request_id.toLowerCase().includes(keyword) ||
        r.summary.product_name.toLowerCase().includes(keyword),
    )
    .sort((a, b) => Date.parse(a.task.created_at) - Date.parse(b.task.created_at))
    .map((r) => ({ ...r.task, review: r.summary }))
  return {
    data: rows.slice((page - 1) * size, page * size),
    pagination: { page, size, total_items: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / size)) },
  }
}

export async function getReviewRequest(requestId: string): Promise<ReviewRequestDetail> {
  await mockDelay()
  me()
  expireLeases()
  return toDetail(findByRequest(requestId))
}

export async function claimTask(taskId: string): Promise<StaffTask> {
  await mockDelay()
  const user = me()
  expireLeases()
  const target = findByTask(taskId)
  if (target.task.status === 'DONE') throw new ApiError(409, 'Task đã hoàn tất.')
  if (target.task.status === 'IN_PROGRESS') {
    if (String(target.task.assignee_id) === String(user.user_id)) return target.task
    throw new ApiError(409, `Task đã được ${target.task.assignee_name ?? 'nhân viên khác'} nhận xử lý.`)
  }
  const holding = requests.filter((r) => r.task.status === 'IN_PROGRESS' && String(r.task.assignee_id) === String(user.user_id))
  if (holding.length >= MAX_IN_PROGRESS) {
    throw new ApiError(409, `Bạn đang giữ ${holding.length} task (${holding.map((r) => r.summary.product_name).join(', ')}). Hãy xử lý xong hoặc trả về hàng đợi trước khi nhận task mới.`)
  }
  const now = Date.now()
  const task: StaffTask = {
    ...target.task,
    status: 'IN_PROGRESS',
    assignee_id: user.user_id,
    assignee_name: user.full_name ?? user.user_name,
    claimed_at: new Date(now).toISOString(),
    lease_expires_at: new Date(now + LEASE_MS).toISOString(),
  }
  update(target, { ...target, summary: { ...target.summary, status: 'IN_REVIEW' }, task })
  return task
}

export async function releaseTask(taskId: string): Promise<StaffTask> {
  await mockDelay()
  expireLeases()
  const target = findByTask(taskId)
  requireHolder(target)
  const task: StaffTask = { ...target.task, status: 'OPEN', assignee_id: null, assignee_name: null, claimed_at: null, lease_expires_at: null }
  update(target, { ...target, summary: { ...target.summary, status: 'PENDING_REVIEW' }, task })
  return task
}

function decide(target: MockRequest, result: 'APPROVED' | 'REJECTED', feedback: string | null): ReviewRequestDetail {
  const user = requireHolder(target)
  const now = new Date().toISOString()
  const next: MockRequest = {
    ...target,
    reviewer_id: user.user_id,
    decided_changes: changedFields(target.current_version, target.product),
    summary: { ...target.summary, status: result },
    reject_reason: feedback,
    reviewed_at: now,
    // EDIT được duyệt: bản sửa trở thành bản đang áp dụng
    current_version: result === 'APPROVED' && target.summary.type === 'EDIT' ? target.product : target.current_version,
    history: target.history.map((h) =>
      h.submission_no === target.summary.submission_no
        ? { ...h, result, reviewed_at: now, reviewer_name: user.full_name ?? user.user_name, feedback }
        : h,
    ),
    // Kết thúc lượt kiểm duyệt: giải phóng lease
    task: { ...target.task, status: 'DONE', lease_expires_at: null },
  }
  update(target, next)
  decisionListeners.forEach((listener) =>
    listener({
      product_id: target.summary.product_id,
      type: target.summary.type,
      result,
      feedback,
      reviewer_name: user.full_name ?? user.user_name,
      reviewed_at: now,
    }),
  )
  return toDetail(next)
}

export async function approveReview(requestId: string): Promise<ReviewRequestDetail> {
  await mockDelay()
  expireLeases()
  return decide(findByRequest(requestId), 'APPROVED', null)
}

export async function rejectReview(requestId: string, reason: string): Promise<ReviewRequestDetail> {
  await mockDelay()
  expireLeases()
  if (!reason.trim()) throw new ApiError(400, 'Bắt buộc nhập lý do')
  return decide(findByRequest(requestId), 'REJECTED', reason.trim())
}

/** GET /staff/review/history — hồ sơ chính người gọi đã quyết định, mới nhất trước */
export async function listMyReviewHistory(params: ReviewHistoryParams = {}): Promise<ReviewHistoryResponse> {
  await mockDelay()
  const user = me()
  const { page = 1, size = 20 } = params
  const from = params.decided_from ? Date.parse(params.decided_from) : null
  const to = params.decided_to ? Date.parse(params.decided_to) : null
  const keyword = params.keyword?.trim().toLowerCase() ?? ''
  if (keyword.length > 100) throw new ApiError(400, 'Từ khoá tối đa 100 ký tự')
  const rows: ReviewHistoryItem[] = requests
    .filter((r) => r.task.status === 'DONE' && r.reviewed_at && String(r.reviewer_id) === String(user.user_id))
    .filter((r) => from === null || Date.parse(r.reviewed_at as string) >= from)
    .filter((r) => to === null || Date.parse(r.reviewed_at as string) < to)
    .filter((r) => !params.result || r.summary.status === params.result)
    .filter((r) => !params.request_type || r.summary.type === params.request_type)
    .filter((r) => !params.inventory_type || r.summary.inventory_type === params.inventory_type)
    .filter(
      (r) =>
        !keyword ||
        [r.summary.request_id, r.task.task_id, r.product.name, r.seller?.name ?? '', String(r.seller?.seller_id ?? '')]
          .some((v) => v.toLowerCase().includes(keyword)),
    )
    .sort((a, b) => Date.parse(b.reviewed_at as string) - Date.parse(a.reviewed_at as string))
    .map((r) => ({
      request_id: r.summary.request_id,
      task_id: r.task.task_id,
      product_id: r.summary.product_id,
      product_name: r.product.name,
      product_subtitle: r.product.brand ?? r.product.category,
      cover_url: r.product.image_urls[0] ?? null,
      type: r.summary.type,
      inventory_type: r.summary.inventory_type,
      changed_fields: r.summary.type === 'EDIT' ? (r.decided_changes ?? changedFields(r.current_version, r.product)) : [],
      seller_id: r.seller?.seller_id ?? null,
      seller_name: r.seller?.name ?? r.summary.seller_name,
      result: r.summary.status === 'REJECTED' ? 'REJECTED' : 'APPROVED',
      reject_reason: r.reject_reason,
      decided_at: r.reviewed_at as string,
    }))
  return {
    data: rows.slice((page - 1) * size, page * size),
    pagination: { page, size, total_items: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / size)) },
  }
}
