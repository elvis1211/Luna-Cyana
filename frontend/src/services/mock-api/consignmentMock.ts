// MOCK API — Dịch vụ ký gửi Online/Premium (dùng khi VITE_USE_MOCK_API=true)
// Chưa có giao diện AUCTION / OPERATIONS Staff nên mock tự giả lập bước của họ:
//  - AUCTION gửi đề xuất ~10 giây sau khi Seller gửi yêu cầu (hoặc yêu cầu xem lại);
//  - OPERATIONS xác nhận nhận hàng Premium ~20 giây sau khi đơn gửi kho được tạo.
import type {
  ConsignmentReturnDetail,
  ConsignmentDetail,
  ConsignmentProposal,
  ConsignmentSummary,
  CreateConsignmentInput,
  FeePaymentResult,
  DiscrepancyDecision,
  InboundOrder,
  RelistInput,
  WithdrawPolicy,
} from '../../types/consignment'
import antiqueImg from '../../assets/luna/cat-antique.jpg'
import watchImg from '../../assets/luna/cat-watch.jpg'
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
    commission_rate: 0.08,
    respond_by: iso(48 * 3_600_000),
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
  // Đơn gửi kho Premium bị kho báo sai lệch khi mở niêm phong — để thử trang theo dõi
  const vaseProposal = {
    ...proposalFor({ name: 'Bình gốm Chu Đậu thế kỷ XV' }, 1, null),
    assessed_market_value: 120_000_000,
    service_fee: 3_500_000,
    market_value_tier: 'Tier 4 (80–120 triệu)',
    status: 'ACCEPTED' as const,
    created_at: iso(-4 * 24 * H),
    respond_by: null,
  }
  items.push({
    consignment_id: `KG-${++seq}`,
    product_id: 'SP-091',
    product_name: 'Bình gốm Chu Đậu thế kỷ XV',
    cover_url: antiqueImg,
    service_type: 'PREMIUM',
    status: 'DISCREPANCY',
    created_at: iso(-5 * 24 * H),
    updated_at: iso(-3 * H),
    desired_reserve: null,
    proposals: [vaseProposal],
    revision_reason: null,
    fee_paid_at: iso(-3 * 24 * H),
    inbound: inboundFor('IB-44', 'GHN-VN-884920194', 'DISCREPANCY', iso(-3 * 24 * H), 120_000_000),
    auction_id: null,
    auction_start_at: null,
    _due: null,
  })

  // Lô đã đấu giá nhưng không đạt giá sàn — để thử luồng đấu giá lại
  const unsoldProposal = {
    ...proposalFor({ name: 'Đồng hồ Patek Philippe Calatrava 5227R' }, 2, 85_000_000),
    assessed_market_value: 95_000_000,
    starting_price: 65_000_000,
    reserve_price: 85_000_000,
    buy_now_price: 110_000_000,
    service_fee: 3_500_000,
    market_value_tier: 'Tier 4 (80–120 triệu)',
    status: 'ACCEPTED' as const,
    created_at: iso(-9 * 24 * H),
    respond_by: null,
  }
  items.push({
    consignment_id: `KG-${++seq}`,
    product_id: 'SP-090',
    product_name: 'Đồng hồ Patek Philippe Calatrava 5227R',
    cover_url: watchImg,
    service_type: 'PREMIUM',
    status: 'UNSOLD',
    created_at: iso(-12 * 24 * H),
    updated_at: iso(-20 * H),
    desired_reserve: 90_000_000,
    proposals: [unsoldProposal],
    revision_reason: null,
    fee_paid_at: iso(-8 * 24 * H),
    inbound: { inbound_id: 'IB-30', tracking_code: 'GHN-LMN9021', status: 'RECEIVED', received_at: iso(-6 * 24 * H), discrepancy_report: null },
    auction_id: null,
    auction_start_at: null,
    last_auction: {
      title: 'Phiên Đồng hồ cổ điển',
      ended_at: iso(-20 * H),
      starting_price: 65_000_000,
      reserve_price: 85_000_000,
      highest_bid: 82_000_000,
      bid_count: 14,
      bidder_count: 6,
      recommended_reserve: 80_000_000,
      recommended_note: 'Mức này sát giá cao nhất phiên trước (82 triệu), giúp tránh chạm sàn ngay khi mở phiên.',
    },
    relist_request: null,
    _due: null,
  })
  // Premium không đấu giá lại: hàng đang được trả về người bán (đã giao GHN)
  items.push({
    consignment_id: `KG-${++seq}`,
    product_id: 'SP-091',
    product_name: 'Bình gốm men lam thời Lê',
    cover_url: antiqueImg,
    service_type: 'PREMIUM',
    status: 'CLOSED',
    created_at: iso(-20 * 24 * H),
    updated_at: iso(-2 * 24 * H),
    desired_reserve: 30_000_000,
    proposals: [unsoldProposal],
    revision_reason: null,
    fee_paid_at: iso(-18 * 24 * H),
    inbound: { inbound_id: 'IB-31', tracking_code: 'GHN-LMN9022', status: 'RECEIVED', received_at: iso(-15 * 24 * H), discrepancy_report: null },
    auction_id: null,
    auction_start_at: null,
    relist_request: null,
    return_shipment: {
      return_id: 'CRT-007',
      reason: 'CLOSED',
      status: 'HANDED_OVER',
      shipping_paid_by: 'SELLER',
      tracking_code: 'GHN-RT-55210',
      created_at: iso(-2 * 24 * H),
      handed_over_at: iso(-20 * H),
      delivered_at: null,
      received_at: null,
    },
    _due: null,
  })
}
seed()

/** Đơn gửi kho mẫu với nhật ký vận hành theo trạng thái */
function inboundFor(inbound_id: string, tracking_code: string, status: InboundOrder['status'], createdAt: string, insured: number): InboundOrder {
  const t0 = Date.parse(createdAt)
  const at = (h: number) => new Date(t0 + h * H).toISOString()
  const events: InboundOrder['events'] = [
    { at: at(0), title: 'Tạo đơn gửi kho', detail: 'Tự động tạo sau khi thanh toán phí dịch vụ ký gửi.', tone: 'ok' },
    { at: at(19), title: 'Bưu tá đã lấy hàng', detail: 'Người bán bàn giao kiện, ký xác nhận biên bản đóng kiện.', tone: 'info' },
    { at: at(31), title: 'Đang trung chuyển', detail: 'Kiện rời bưu cục, đang về trung tâm khai thác.', tone: 'info' },
  ]
  if (status !== 'CREATED' && status !== 'IN_TRANSIT') {
    events.push({ at: at(44), title: 'Kiện đến kho Luna Cyana', detail: 'Bàn giao tại cửa nhập kho, đã ký nhận 01 kiện.', tone: 'ok' })
  }
  if (status === 'RECEIVED') events.push({ at: at(46), title: 'Kho xác nhận nhận hàng', detail: 'Mở niêm phong dưới camera, hiện trạng khớp hồ sơ.', tone: 'ok' })
  if (status === 'DISCREPANCY') {
    events.push({ at: at(46), title: 'Tạm dừng lên lịch – có sai lệch', detail: 'Kho phát hiện hiện trạng khác hồ sơ khi mở niêm phong; hồ sơ chờ người bán phản hồi.', tone: 'bad' })
  }
  return {
    inbound_id,
    tracking_code,
    status,
    received_at: status === 'RECEIVED' ? at(46) : null,
    discrepancy_report:
      status === 'DISCREPANCY' ? 'Phát hiện vết mẻ khoảng 2mm ở miệng bình, không có trong ảnh hồ sơ đã duyệt. Tem niêm phong kiện còn nguyên.' : null,
    created_at: createdAt,
    insured_value: insured,
    sender: { name: 'Người bán', address: '12 Lê Duẩn, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh', phone_masked: '090 ••• ••89' },
    warehouse: { name: 'Kho Luna Cyana Hà Nội', address: 'Tầng hầm B4, 18 Phố Tràng Tiền, Phường Tràng Tiền, Quận Hoàn Kiếm, Hà Nội' },
    events: events.slice().reverse(),
    discrepancy:
      status === 'DISCREPANCY'
        ? { reported_at: at(46), inspector: 'Hoàng Nam (Kho & Vận hành)', photos: [antiqueImg, antiqueImg], seller_response: null, response_note: null, responded_at: null }
        : null,
  }
}

export async function respondDiscrepancy(consignmentId: string, decision: DiscrepancyDecision, note: string): Promise<ConsignmentDetail> {
  await mockDelay()
  const c = find(consignmentId)
  if (c.status !== 'DISCREPANCY' || !c.inbound?.discrepancy) throw new ApiError(409, 'Hồ sơ không có biên bản sai lệch cần phản hồi.')
  if (c.inbound.discrepancy.seller_response) throw new ApiError(409, 'Bạn đã phản hồi biên bản này.')
  if (decision === 'DISPUTE' && note.trim().length < 20) throw new ApiError(400, 'Nêu lý do khiếu nại, tối thiểu 20 ký tự.')
  const now = new Date().toISOString()
  const events = [
    {
      at: now,
      title: decision === 'ACCEPT' ? 'Người bán chấp nhận hiện trạng' : 'Người bán khiếu nại biên bản',
      detail: decision === 'ACCEPT' ? 'Bộ phận đấu giá cập nhật hồ sơ theo hiện trạng mới và xếp lịch lại.' : 'Chuyển CSKH đối soát video đóng kiện và video mở niêm phong.',
      tone: 'info' as const,
    },
    ...(c.inbound.events ?? []),
  ]
  return save({
    ...c,
    updated_at: now,
    inbound: { ...c.inbound, events, discrepancy: { ...c.inbound.discrepancy, seller_response: decision, response_note: note.trim() || null, responded_at: now } },
  })
}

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

/** Khớp OpsSettings.onlineWithdrawRetainRate của backend (mặc định 20%) */
const ONLINE_WITHDRAW_RETAIN_RATE = 0.2
const WITHDRAWABLE: ConsignmentDetail['status'][] = ['SUBMITTED', 'PROPOSED', 'REVISION_REQUESTED', 'ACCEPTED']

function acceptedFee(c: ConsignmentDetail) {
  return c.proposals.find((p) => p.status === 'ACCEPTED')?.service_fee ?? 0
}

function withdrawPolicy(c: ConsignmentDetail): WithdrawPolicy {
  const afterFeePaid = c.status === 'FEE_PAID' && c.service_type === 'ONLINE'
  if (!afterFeePaid) {
    return { allowed: WITHDRAWABLE.includes(c.status), after_fee_paid: false, retain_rate: ONLINE_WITHDRAW_RETAIN_RATE, retained_amount: null, refund_amount: null }
  }
  const fee = acceptedFee(c)
  const retained = Math.min(fee, Math.round(fee * ONLINE_WITHDRAW_RETAIN_RATE))
  return { allowed: true, after_fee_paid: true, retain_rate: ONLINE_WITHDRAW_RETAIN_RATE, retained_amount: retained, refund_amount: fee - retained }
}

function strip(c: (typeof items)[number]): ConsignmentDetail {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _due, ...rest } = c
  return { ...rest, withdraw_policy: withdrawPolicy(rest) }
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
  if (c.status === 'WITHDRAWN') throw new ApiError(409, 'Yêu cầu đã được rút.')
  const policy = withdrawPolicy(c)
  if (!policy.allowed) throw new ApiError(409, 'Trạng thái hồ sơ hiện tại không cho phép rút.')
  setMockSellerProductLock(c.product_id, null)
  const now = new Date().toISOString()
  const refund = policy.after_fee_paid
    ? { fee_refund_amount: policy.refund_amount, fee_retained_amount: policy.retained_amount, fee_refunded_at: now }
    : {}
  return save({ ...c, ...refund, status: 'WITHDRAWN', updated_at: now, _due: null })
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

export async function requestRelist(consignmentId: string, input?: RelistInput): Promise<ConsignmentDetail> {
  await mockDelay()
  const c = find(consignmentId)
  if (c.status !== 'UNSOLD') throw new ApiError(409, 'Chỉ đăng ký đấu giá lại khi phiên không bán được (UNSOLD).')
  if (input) {
    if (!Number.isInteger(input.reserve_price) || input.reserve_price <= 0) throw new ApiError(400, 'Giá sàn mong muốn không hợp lệ.')
    const start = c.last_auction?.starting_price ?? 0
    if (input.reserve_price < start) throw new ApiError(400, 'Giá sàn không được thấp hơn giá khởi điểm phiên trước.')
  }
  return save({
    ...c,
    status: 'FEE_PAID',
    auction_id: null,
    auction_start_at: null,
    relist_request: input ? { ...input, note: input.note?.trim() || null, submitted_at: new Date().toISOString() } : null,
    updated_at: new Date().toISOString(),
  })
}

// ── Trả hàng ký gửi về người bán (mock): dựng từ return_shipment của hồ sơ ──
export async function getConsignmentReturn(consignmentId: string): Promise<ConsignmentReturnDetail> {
  const d = await getConsignment(consignmentId)
  const r = d.return_shipment
  if (!r) throw new ApiError(404, 'Chưa có đơn trả hàng.')
  return {
    ...r,
    return_id: r.return_id ?? 'CRT-001',
    created_at: r.created_at ?? new Date(Date.now() - 864e5).toISOString(),
    consignment_id: d.consignment_id,
    product_name: d.product_name,
    cover_url: d.cover_url ?? null,
    service_type: d.service_type,
    carrier: 'GHN',
    from_warehouse: 'Kho trung tâm Hồ Chí Minh',
    to_address: { receiver_name: 'Người bán demo', receiver_phone: '0900000000', line: '12 Nguyễn Huệ, Phường Bến Nghé, Quận 1, Hồ Chí Minh' },
  }
}

export async function confirmReturnReceived(consignmentId: string): Promise<ConsignmentReturnDetail> {
  const d = await getConsignmentReturn(consignmentId)
  if (d.status !== 'HANDED_OVER' && d.status !== 'DELIVERED') throw new ApiError(409, 'Đơn trả hàng chưa được giao cho GHN.')
  return { ...d, status: 'RECEIVED', received_at: new Date().toISOString(), delivered_at: d.delivered_at ?? new Date().toISOString() }
}
