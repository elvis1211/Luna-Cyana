// MOCK API — Dịch vụ ký gửi Online/Premium (dùng khi VITE_USE_MOCK_API=true)
// Chưa có giao diện AUCTION / OPERATIONS Staff nên mock tự giả lập bước của họ:
//  - AUCTION gửi đề xuất ~10 giây sau khi Seller gửi yêu cầu (hoặc yêu cầu xem lại);
//  - OPERATIONS xác nhận nhận hàng Premium ~20 giây sau khi đơn gửi kho được tạo.
import type {
  ConsignmentDetail,
  ConsignmentProposal,
  ConsignmentSummary,
  CreateConsignmentInput,
  FeePaymentResult,
} from '../../types/consignment'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'
import { getMockSellerProduct, setMockSellerProductLock } from './sellerProductMock'

const S = 1000
const H = 3_600_000
const AUCTION_REPLY_MS = 10 * S
const OPS_RECEIVE_MS = 20 * S
const iso = (offset: number) => new Date(Date.now() + offset).toISOString()
const LOCK_REASON = 'Sản phẩm đang trong quy trình ký gửi đấu giá, không thể chỉnh sửa.'

/** Tier minh hoạ — mức phí chính thức còn chờ chốt (BR-FEE-03), không phải biểu phí thật */
function proposalFor(product: { name: string }, version: number, desired: number | null): ConsignmentProposal {
  const base = 40_000_000 + (product.name.length % 7) * 5_000_000
  const reserve = desired ?? Math.round((base * 0.8) / 100_000) * 100_000
  return {
    proposal_id: `PR-${Date.now()}-${version}`,
    version,
    market_value_tier: base >= 50_000_000 ? 'Tier 3 (50–200 triệu)' : 'Tier 2 (20–50 triệu)',
    assessed_market_value: base,
    starting_price: Math.round((base * 0.6) / 100_000) * 100_000,
    reserve_price: version > 1 ? Math.round(reserve * 0.95) : reserve,
    buy_now_price: Math.round((base * 1.3) / 100_000) * 100_000,
    service_fee: base >= 50_000_000 ? 1_500_000 : 800_000,
    note: version > 1 ? 'Đã xem lại Reserve theo yêu cầu của bạn.' : 'Đề xuất dựa trên ảnh và hồ sơ đã được duyệt.',
    created_at: new Date().toISOString(),
    status: 'ACTIVE',
  }
}

let seq = 300
let items: (ConsignmentDetail & { _due: number | null })[] = []

function seed() {
  // SP-104: Birkin (Premium, đã lên lịch phiên); SP-105: Hasselblad (Online, đang có đề xuất chờ Seller)
  const birkin = getMockSellerProduct('SP-104')
  if (birkin) {
    const accepted = { ...proposalFor(birkin.product, 1, null), status: 'ACCEPTED' as const, created_at: iso(-5 * 24 * H) }
    items.push({
      consignment_id: `KG-${++seq}`,
      product_id: birkin.product_id,
      product_name: birkin.product.name,
      cover_url: birkin.product.image_urls[0] ?? null,
      service_type: 'PREMIUM',
      status: 'SCHEDULED',
      created_at: iso(-6 * 24 * H),
      updated_at: iso(-1 * 24 * H),
      desired_reserve: null,
      proposals: [accepted],
      revision_reason: null,
      fee_paid_at: iso(-4 * 24 * H),
      inbound: { inbound_id: 'IB-21', tracking_code: 'GHN-LMN8842', status: 'RECEIVED', received_at: iso(-2 * 24 * H), discrepancy_report: null },
      auction_id: 'AUC-1210',
      auction_start_at: iso(2 * 24 * H),
      _due: null,
    })
  }
  const camera = getMockSellerProduct('SP-105')
  if (camera) {
    items.push({
      consignment_id: `KG-${++seq}`,
      product_id: camera.product_id,
      product_name: camera.product.name,
      cover_url: camera.product.image_urls[0] ?? null,
      service_type: 'ONLINE',
      status: 'PROPOSED',
      created_at: iso(-30 * H),
      updated_at: iso(-6 * H),
      desired_reserve: 30_000_000,
      proposals: [{ ...proposalFor(camera.product, 1, 30_000_000), created_at: iso(-6 * H) }],
      revision_reason: null,
      fee_paid_at: null,
      inbound: null,
      auction_id: null,
      auction_start_at: null,
      _due: null,
    })
    setMockSellerProductLock(camera.product_id, LOCK_REASON)
  }
}
seed()

/** Giả lập bước của AUCTION / OPERATIONS khi đến hạn */
function tick() {
  const now = Date.now()
  items = items.map((c) => {
    if (c._due === null || c._due > now) return c
    if (c.status === 'SUBMITTED' || c.status === 'REVISION_REQUESTED') {
      const product = getMockSellerProduct(c.product_id)
      const version = c.proposals.length + 1
      const proposals = c.proposals.map((p) => (p.status === 'ACTIVE' ? { ...p, status: 'SUPERSEDED' as const } : p))
      return {
        ...c,
        status: 'PROPOSED',
        proposals: [...proposals, proposalFor(product?.product ?? { name: c.product_name }, version, c.desired_reserve)],
        updated_at: new Date().toISOString(),
        _due: null,
      }
    }
    if (c.status === 'INBOUND_CREATED' && c.inbound) {
      return {
        ...c,
        status: 'RECEIVED',
        inbound: { ...c.inbound, status: 'RECEIVED', received_at: new Date().toISOString() },
        updated_at: new Date().toISOString(),
        _due: null,
      }
    }
    return c
  })
}

function strip(c: (typeof items)[number]): ConsignmentDetail {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _due, ...rest } = c
  return rest
}

function find(consignmentId: string) {
  tick()
  const found = items.find((c) => c.consignment_id.toLowerCase() === consignmentId.toLowerCase())
  if (!found) throw new ApiError(404, 'Không tìm thấy yêu cầu ký gửi')
  return found
}

function save(next: (typeof items)[number]): ConsignmentDetail {
  items = items.map((c) => (c.consignment_id === next.consignment_id ? next : c))
  return strip(next)
}

function activeProposal(c: (typeof items)[number], proposalId: string) {
  const proposal = c.proposals.find((p) => p.proposal_id === proposalId)
  if (!proposal) throw new ApiError(404, 'Không tìm thấy đề xuất')
  if (proposal.status !== 'ACTIVE' || c.status !== 'PROPOSED') throw new ApiError(409, 'Đề xuất này không còn hiệu lực.')
  return proposal
}

export async function createConsignment(body: CreateConsignmentInput): Promise<ConsignmentDetail> {
  await mockDelay()
  const product = getMockSellerProduct(body.product_id)
  if (!product) throw new ApiError(404, 'Không tìm thấy sản phẩm')
  if (product.inventory_type !== 'CONSIGNMENT' || product.status !== 'APPROVED') {
    throw new ApiError(422, 'Chỉ sản phẩm đã được duyệt trong Kho Ký Gửi mới đăng ký được dịch vụ ký gửi.')
  }
  if (items.some((c) => c.product_id === product.product_id && c.status !== 'WITHDRAWN')) {
    throw new ApiError(409, 'Sản phẩm này đã có yêu cầu ký gửi đang xử lý.')
  }
  const now = new Date().toISOString()
  const created = {
    consignment_id: `KG-${++seq}`,
    product_id: product.product_id,
    product_name: product.product.name,
    cover_url: product.product.image_urls[0] ?? null,
    service_type: body.service_type,
    status: 'SUBMITTED' as const,
    created_at: now,
    updated_at: now,
    desired_reserve: body.desired_reserve,
    proposals: [],
    revision_reason: null,
    fee_paid_at: null,
    inbound: null,
    auction_id: null,
    auction_start_at: null,
    _due: Date.now() + AUCTION_REPLY_MS,
  }
  items = [created, ...items]
  setMockSellerProductLock(product.product_id, LOCK_REASON)
  return strip(created)
}

export async function listConsignments(): Promise<{ data: ConsignmentSummary[] }> {
  await mockDelay()
  tick()
  return {
    data: [...items]
      .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
      .map((c) => ({
        consignment_id: c.consignment_id,
        product_id: c.product_id,
        product_name: c.product_name,
        cover_url: c.cover_url,
        service_type: c.service_type,
        status: c.status,
        created_at: c.created_at,
        updated_at: c.updated_at,
      })),
  }
}

export async function getConsignment(consignmentId: string): Promise<ConsignmentDetail> {
  await mockDelay()
  return strip(find(consignmentId))
}

export async function acceptProposal(consignmentId: string, proposalId: string): Promise<ConsignmentDetail> {
  await mockDelay()
  const c = find(consignmentId)
  activeProposal(c, proposalId)
  return save({
    ...c,
    status: 'ACCEPTED',
    proposals: c.proposals.map((p) => (p.proposal_id === proposalId ? { ...p, status: 'ACCEPTED' } : p)),
    updated_at: new Date().toISOString(),
  })
}

export async function requestRevision(consignmentId: string, proposalId: string, reason: string): Promise<ConsignmentDetail> {
  await mockDelay()
  if (!reason.trim()) throw new ApiError(400, 'Nhập lý do muốn xem lại Reserve.')
  const c = find(consignmentId)
  activeProposal(c, proposalId)
  return save({ ...c, status: 'REVISION_REQUESTED', revision_reason: reason.trim(), updated_at: new Date().toISOString(), _due: Date.now() + AUCTION_REPLY_MS })
}

export async function withdrawConsignment(consignmentId: string): Promise<ConsignmentDetail> {
  await mockDelay()
  const c = find(consignmentId)
  if (c.fee_paid_at) {
    // BR-CON-02 [CẦN CHỐT]: chưa có chính sách hoàn/giữ phí → chặn rút sau khi đã trả phí
    throw new ApiError(409, 'Đã thanh toán phí dịch vụ nên chưa thể rút yêu cầu. Chính sách hoàn phí đang chờ chốt; vui lòng liên hệ hỗ trợ.')
  }
  if (c.status === 'WITHDRAWN') throw new ApiError(409, 'Yêu cầu đã được rút.')
  setMockSellerProductLock(c.product_id, null)
  return save({ ...c, status: 'WITHDRAWN', updated_at: new Date().toISOString(), _due: null })
}

const PAID = new Map<string, FeePaymentResult>()

export async function payServiceFee(consignmentId: string, idempotencyKey: string): Promise<FeePaymentResult> {
  await mockDelay()
  const replay = PAID.get(idempotencyKey)
  if (replay) return replay
  const c = find(consignmentId)
  if (c.status !== 'ACCEPTED') throw new ApiError(409, 'Chỉ thanh toán phí sau khi đã đồng ý đề xuất.')
  const now = new Date().toISOString()
  const premium = c.service_type === 'PREMIUM'
  const consignment = save({
    ...c,
    // Premium: thanh toán thành công thì tự sinh đơn gửi kho (BR-CON-04); Online: chờ AUCTION lên lịch
    status: premium ? 'INBOUND_CREATED' : 'FEE_PAID',
    fee_paid_at: now,
    inbound: premium ? { inbound_id: `IB-${seq}`, tracking_code: `GHN-${Math.random().toString(36).slice(2, 9).toUpperCase()}`, status: 'CREATED', received_at: null, discrepancy_report: null } : null,
    updated_at: now,
    _due: premium ? Date.now() + OPS_RECEIVE_MS : null,
  })
  const result = { payment_url: null, consignment }
  PAID.set(idempotencyKey, result)
  return result
}

export async function requestRelist(consignmentId: string): Promise<ConsignmentDetail> {
  await mockDelay()
  const c = find(consignmentId)
  if (c.status !== 'UNSOLD') throw new ApiError(409, 'Chỉ đăng ký đấu giá lại khi phiên không bán được (UNSOLD).')
  return save({ ...c, status: 'FEE_PAID', auction_id: null, auction_start_at: null, updated_at: new Date().toISOString() })
}
