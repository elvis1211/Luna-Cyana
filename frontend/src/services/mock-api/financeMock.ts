// =============================================================================
// MOCK API — Tài chính (Staff nhóm FINANCE): dashboard, danh sách & chi tiết giải ngân
//   Tài khoản demo: finance@gmail.com / Abc@1234 (Mai Linh)
//   Quy trình: Đủ điều kiện → (khoản từ 50.000.000đ) Đề xuất → Chờ duyệt cấp 2 → Đã giải ngân;
//   khoản nhỏ hơn giải ngân luôn. Người đề xuất không thể là người duyệt.
//   Dữ liệu mẫu: "Trần Vĩnh Hưng" do người khác đề xuất (Mai Linh duyệt được),
//   "Đỗ Gia Huy" do chính Mai Linh đề xuất (phải chờ người khác).
// =============================================================================
import type {
  ApprovalStep,
  CodBatch,
  CodListParams,
  CodListResponse,
  CodOrder,
  CodReconcileResult,
  CodTab,
  FinanceDashboard,
  FinanceKpis,
  GatewayCase,
  GatewayVerdict,
  PayoutCondition,
  PayoutDetail,
  PayoutItem,
  PayoutListParams,
  PayoutListResponse,
  PayoutSource,
  PayoutStatus,
  PayoutStatusFilter,
  RecordRefundPayload,
  RefundClaim,
  RefundRecord,
  RevenueDay,
  RevenueMetric,
  RevenueReport,
} from '../../types/finance'
import { ApiError } from '../apiError'
import { getMockSessionUser } from './authMock'
import { mockDelay } from './mockUtils'

const DUAL_APPROVAL_THRESHOLD = 50_000_000
/** Trên mức này là vượt hạn mức chuẩn */
const STANDARD_LIMIT = 1_000_000_000
const PRIORITY_SIZE = 5
/** Số ngày giữ tiền sau giao hàng thành công */
const HOLD_DAYS = 7
const INFRA_FEE = 3_000
/** Hoa hồng sàn mặc định: đấu giá 10%, bán trực tiếp 6% (các dòng mẫu đầu danh sách ghi phí cụ thể) */
const COMMISSION_RATE: Record<PayoutSource, number> = { AUCTION: 0.1, DIRECT_SALE: 0.06 }
const MY_TITLE = 'Chuyên viên Tài chính'
const loadedAt = Date.now()
const agoMs = (minutes: number) => new Date(loadedAt - minutes * 60_000).toISOString()
const DAY_MIN = 24 * 60

const PEER: Omit<ApprovalStep, 'at'> = { name: 'Phạm Quốc Bảo', title: 'Chuyên viên Tài chính' }
const LEAD: Omit<ApprovalStep, 'at'> = { name: 'Đặng Thu Hà', title: 'Trưởng nhóm Tài chính' }
const BANKS = ['TPBank', 'Vietcombank', 'Techcombank', 'MB Bank', 'ACB', 'VPBank']

interface MockPayout extends Omit<PayoutItem, 'proposed_by_me'> {
  /** Phút trước lúc tải trang mà đơn được giao thành công */
  delivered_ago_min: number
  hold_reason: string | null
  released_at: string | null
  /** Người đề xuất là người đang đăng nhập (dữ liệu mẫu) */
  proposer_is_session?: boolean
}

const me = (): Omit<ApprovalStep, 'at'> => {
  const u = getMockSessionUser()
  return { name: u?.full_name ?? u?.user_name ?? 'Nhân viên', title: MY_TITLE }
}

function payout(
  payout_id: string,
  seller_name: string,
  product_name: string,
  source: PayoutSource,
  gross_amount: number,
  status: PayoutStatus,
  minutesAgo: number,
  opts: { fee?: number; proposerIsMe?: boolean } = {},
): MockPayout {
  const platform_fee = opts.fee ?? Math.round((gross_amount * COMMISSION_RATE[source]) / 1000) * 1000 + INFRA_FEE
  const net_amount = gross_amount - platform_fee
  const required_approvals = net_amount >= DUAL_APPROVAL_THRESHOLD ? 2 : 1
  const at = (offset: number) => agoMs(minutesAgo - offset)
  let approvals: ApprovalStep[] = []
  if (status === 'PENDING_APPROVAL' && !opts.proposerIsMe) approvals = [{ ...PEER, at: at(20) }]
  if (status === 'RELEASED') approvals = required_approvals === 2 ? [{ ...PEER, at: at(20) }, { ...LEAD, at: at(45) }] : [{ ...PEER, at: at(20) }]
  return {
    payout_id,
    seller_name,
    product_name,
    source,
    gross_amount,
    platform_fee,
    net_amount,
    status,
    required_approvals,
    approvals,
    proposer_is_session: opts.proposerIsMe,
    created_at: agoMs(minutesAgo + 30),
    eligible_at: status === 'NOT_ELIGIBLE' ? null : agoMs(minutesAgo),
    delivered_ago_min: status === 'NOT_ELIGIBLE' ? 3 * DAY_MIN : minutesAgo + HOLD_DAYS * DAY_MIN,
    hold_reason: status === 'ON_HOLD' ? 'Người mua mở khiếu nại: sản phẩm có vết xước không được mô tả trong tin đăng.' : null,
    released_at: status === 'RELEASED' ? at(45) : null,
  }
}

const SELLERS = ['Hoàng Minh Đức', 'Trịnh Ngọc Ánh', 'Lý Quang Vinh', 'Đinh Thị Mai', 'Ngô Bảo Khánh', 'Tạ Hải Yến', 'Châu Gia Bảo', 'Mạc Thanh Hương', 'Lâm Tuấn Kiệt', 'Hà Phương Thảo']
const PRODUCTS = ['Đồng hồ Omega Speedmaster', 'Túi Chanel Classic Flap', 'Tượng đồng Phật Di Lặc', 'Bình hút thuốc men rạn', 'Nhẫn ngọc bích Myanmar', 'Tranh lụa "Thiếu nữ bên hoa"', 'Bút Parker Duofold Centennial', 'Máy ảnh Hasselblad 500C/M', 'Lư hương đồng thời Nguyễn', 'Vòng cổ ngọc trai Akoya']
/** Phân bổ trạng thái các khoản phát sinh thêm để các tab có số liệu */
const FILLER: [PayoutStatus, number][] = [['ELIGIBLE', 16], ['PENDING_APPROVAL', 10], ['ON_HOLD', 4], ['RELEASED', 18]]

const payouts: MockPayout[] = [
  payout('disb-9041', 'Trần Vĩnh Hưng', 'Đồng hồ Rolex Daytona 116500LN', 'AUCTION', 660_000_000, 'PENDING_APPROVAL', 42, { fee: 66_000_000 }),
  payout('disb-9042', 'Nguyễn Thùy Linh', 'Túi Hermès Kelly 28 Togo', 'DIRECT_SALE', 45_000_000, 'ELIGIBLE', 65, { fee: 2_850_000 }),
  payout('disb-9040', 'Vũ Hoàng Nam', 'Bình gốm men lam thời Lê', 'DIRECT_SALE', 120_000_000, 'ELIGIBLE', 96, { fee: 7_203_000 }),
  payout('disb-9039', 'Đỗ Gia Huy', 'Ấm tử sa Nghi Hưng', 'DIRECT_SALE', 89_000_000, 'PENDING_APPROVAL', 110, { fee: 5_340_000, proposerIsMe: true }),
  payout('disb-9038', 'Phan Bảo Trâm', 'Nhẫn kim cương 1.2ct GIA', 'DIRECT_SALE', 20_000_000, 'ELIGIBLE', 128, { fee: 1_400_000 }),
  payout('disb-9037', 'Lê Khang', 'Tranh sơn dầu "Phố cổ mùa thu"', 'AUCTION', 750_000_000, 'RELEASED', 175, { fee: 75_000_000 }),
  payout('disb-9036', 'Bùi Văn Hào', 'Bút Montblanc Meisterstück 149', 'DIRECT_SALE', 15_000_000, 'NOT_ELIGIBLE', 210, { fee: 1_050_000 }),
]
{
  let seq = 9035
  let seed = 7
  const next = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
  FILLER.forEach(([status, count]) => {
    for (let i = 0; i < count; i++) {
      const source: PayoutSource = next() < 0.5 ? 'AUCTION' : 'DIRECT_SALE'
      let gross = Math.round((8 + next() * (source === 'AUCTION' ? 400 : 90)) * 1_000) * 1_000
      // "Chờ duyệt cấp 2" chỉ có ở khoản cần 2 bước
      if (status === 'PENDING_APPROVAL' && gross < 80_000_000) gross += 80_000_000
      const n = seq--
      payouts.push(payout(`disb-${n}`, SELLERS[n % SELLERS.length], PRODUCTS[(n * 3) % PRODUCTS.length], source, gross, status, 240 + (9035 - n) * 47))
    }
  })
  payouts.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
}

const kpis: FinanceKpis = {
  pending_payout_amount: 1_428_650_000,
  pending_payout_count: 18,
  held_amount: 382_400_000,
  held_count: 5,
  cod_pending_amount: 895_120_000,
  cod_pending_orders: 142,
  released_month_amount: 14_850_900_000,
}

const codBatches: CodBatch[] = [
  { batch_id: 'cod-2026-w19', carrier: 'GHN', period_label: 'Tuần 19', order_count: 48, amount: 320_450_000, status: 'MATCHED', match_rate: 1 },
  { batch_id: 'cod-2026-w18', carrier: 'GHTK', period_label: 'Tuần 18', order_count: 52, amount: 384_120_000, status: 'RECONCILED' },
  { batch_id: 'cod-2026-w17', carrier: 'GHN', period_label: 'Tuần 17', order_count: 36, amount: 210_800_000, status: 'COMPLETED' },
  { batch_id: 'cod-2026-w16', carrier: 'Viettel Post', period_label: 'Tuần 16', order_count: 41, amount: 275_600_000, status: 'COMPLETED' },
]

/** Người đề xuất (bước 1) — với dữ liệu mẫu "do tôi đề xuất" thì là người đang đăng nhập */
function steps(p: MockPayout): ApprovalStep[] {
  if (p.proposer_is_session && p.status === 'PENDING_APPROVAL' && p.approvals.length === 0) {
    return [{ ...me(), at: agoMs(Math.max(0, (loadedAt - Date.parse(p.eligible_at ?? p.created_at)) / 60_000 - 15)) }]
  }
  return p.approvals
}

function view(p: MockPayout): PayoutItem {
  const approvals = steps(p)
  return {
    payout_id: p.payout_id,
    seller_name: p.seller_name,
    product_name: p.product_name,
    source: p.source,
    gross_amount: p.gross_amount,
    platform_fee: p.platform_fee,
    net_amount: p.net_amount,
    status: p.status,
    required_approvals: p.required_approvals,
    approvals,
    proposed_by_me: p.status === 'PENDING_APPROVAL' && approvals[0]?.name === me().name,
    created_at: p.created_at,
    eligible_at: p.eligible_at,
  }
}

const hashOf = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 10_000, 0)
const vnDateTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hour12: false })
const vnMonth = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', month: 'numeric', year: 'numeric' })

function detail(p: MockPayout): PayoutDetail {
  const h = hashOf(p.payout_id)
  const payment_method = p.source === 'DIRECT_SALE' && h % 3 !== 0 ? 'COD' : 'WALLET'
  const delivered = loadedAt - p.delivered_ago_min * 60_000
  const holdUntil = new Date(delivered + HOLD_DAYS * DAY_MIN * 60_000)
  const holdMet = Date.now() >= holdUntil.getTime()
  const commission = p.platform_fee - INFRA_FEE
  const cod = codBatches[h % 2]
  const conditions: PayoutCondition[] = [
    {
      key: 'HOLD_PERIOD',
      label: `Đã đủ ${HOLD_DAYS} ngày sau giao hàng thành công`,
      detail: `(${holdMet ? 'Đủ điều kiện' : 'Sẽ đủ điều kiện'} từ ${vnDateTime.format(holdUntil).replace(',', '')})`,
      met: holdMet,
    },
    p.status === 'ON_HOLD'
      ? { key: 'NO_DISPUTE', label: 'Không có khiếu nại đang mở', detail: '(Người mua đang có khiếu nại chưa xử lý xong)', met: false }
      : { key: 'NO_DISPUTE', label: 'Không có khiếu nại đang mở', detail: '(Không có tranh chấp hoặc khiếu nại từ người mua)', met: true },
    payment_method === 'COD'
      ? {
          key: 'COD_RECONCILED',
          label: 'Đã đối soát tiền thu hộ',
          detail: `(Áp dụng cho đơn COD, đợt đối soát ${cod.period_label} · ${cod.carrier} đã khớp 100%)`,
          met: true,
        }
      : { key: 'COD_RECONCILED', label: 'Đã đối soát tiền thu hộ', detail: '(Không áp dụng — người mua đã thanh toán trực tuyến)', met: true },
  ]
  return {
    ...view(p),
    delivered_at: new Date(delivered).toISOString(),
    payment_method,
    conditions,
    commission_rate: commission / p.gross_amount,
    commission,
    infra_fee: INFRA_FEE,
    payee_account: `${BANKS[h % BANKS.length]} •••• ${String(1000 + (h * 7) % 9000)}`,
    debit_account: 'TK Vận hành BLUEMOON-01',
    ledger: { from: 'TK 3388', to: 'TK 1121' },
    interbank_fee: 0,
    period_label: `T${vnMonth.format(new Date(p.eligible_at ?? Date.now()))}`,
    over_standard_limit: p.net_amount > STANDARD_LIMIT,
    hold_reason: p.hold_reason,
    released_at: p.released_at,
  }
}

function find(payoutId: string) {
  const item = payouts.find((p) => p.payout_id === payoutId)
  if (!item) throw new ApiError(404, 'Không tìm thấy khoản giải ngân')
  return item
}

export async function getFinanceDashboard(): Promise<FinanceDashboard> {
  await mockDelay()
  const open = payouts.filter((p) => p.status === 'PENDING_APPROVAL' || p.status === 'ELIGIBLE')
  return {
    kpis: { ...kpis },
    priority_payouts: open.slice(0, PRIORITY_SIZE).map(view),
    cod_batches: codBatches.map((b) => ({ ...b })),
    dual_approval_threshold: DUAL_APPROVAL_THRESHOLD,
  }
}

const TABS: PayoutStatusFilter[] = ['ALL', 'ELIGIBLE', 'PENDING_APPROVAL', 'ON_HOLD', 'RELEASED']
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0111/gi, 'd').toLowerCase()

export async function listPayouts(params: PayoutListParams): Promise<PayoutListResponse> {
  await mockDelay()
  const q = normalize(params.q?.trim() ?? '')
  const size = Math.min(Math.max(params.size ?? 10, 1), 100)
  const status = params.status ?? 'ALL'
  const base = payouts.filter(
    (p) => (!params.source || p.source === params.source) && (!q || normalize(`${p.seller_name} ${p.product_name}`).includes(q)),
  )
  const counts = Object.fromEntries(TABS.map((t) => [t, t === 'ALL' ? base.length : base.filter((p) => p.status === t).length])) as Record<
    PayoutStatusFilter,
    number
  >
  const rows = status === 'ALL' ? base : base.filter((p) => p.status === status)
  const total_pages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(Math.max(params.page ?? 1, 1), total_pages)
  return {
    data: rows.slice((page - 1) * size, page * size).map(view),
    pagination: { page, size, total_items: rows.length, total_pages },
    counts,
  }
}

export async function getPayout(payoutId: string): Promise<PayoutDetail> {
  await mockDelay()
  return detail(find(payoutId))
}

function markReleased(item: MockPayout) {
  item.status = 'RELEASED'
  item.released_at = new Date().toISOString()
  kpis.pending_payout_amount -= item.net_amount
  kpis.pending_payout_count -= 1
  kpis.released_month_amount += item.net_amount
}

export async function proposePayout(payoutId: string): Promise<PayoutDetail> {
  await mockDelay()
  const item = find(payoutId)
  if (item.status !== 'ELIGIBLE') throw new ApiError(409, 'Chỉ đề xuất được khoản đang đủ điều kiện')
  if (item.required_approvals < 2) throw new ApiError(409, 'Khoản dưới ngưỡng duyệt kép được giải ngân trực tiếp')
  item.approvals = [{ ...me(), at: new Date().toISOString() }]
  item.status = 'PENDING_APPROVAL'
  return detail(item)
}

export async function approvePayout(payoutId: string): Promise<PayoutDetail> {
  await mockDelay()
  const item = find(payoutId)
  if (item.status !== 'PENDING_APPROVAL') throw new ApiError(409, 'Khoản này không còn chờ duyệt')
  const proposer = steps(item)[0]
  if (proposer?.name === me().name) throw new ApiError(409, 'Người đề xuất không thể là người duyệt')
  item.approvals = [...steps(item), { ...me(), at: new Date().toISOString() }]
  item.proposer_is_session = false
  markReleased(item)
  return detail(item)
}

export async function releasePayout(payoutId: string): Promise<PayoutDetail> {
  await mockDelay()
  const item = find(payoutId)
  if (item.status !== 'ELIGIBLE') throw new ApiError(409, 'Khoản này chưa đủ điều kiện giải ngân')
  if (item.required_approvals > 1) throw new ApiError(409, 'Khoản từ 50.000.000đ cần đề xuất và người duyệt thứ hai')
  item.approvals = [{ ...me(), at: new Date().toISOString() }]
  markReleased(item)
  return detail(item)
}

export async function unholdPayout(payoutId: string, reason: string): Promise<PayoutDetail> {
  await mockDelay()
  const item = find(payoutId)
  if (!reason.trim()) throw new ApiError(400, 'Vui lòng nhập lý do bỏ tạm giữ')
  if (item.status !== 'ON_HOLD') throw new ApiError(409, 'Khoản này không đang tạm giữ')
  item.status = 'ELIGIBLE'
  item.hold_reason = null
  return detail(item)
}

export async function holdPayout(payoutId: string, reason: string): Promise<PayoutDetail> {
  await mockDelay()
  const item = find(payoutId)
  if (!reason.trim()) throw new ApiError(400, 'Vui lòng nhập lý do tạm giữ')
  if (item.status !== 'PENDING_APPROVAL' && item.status !== 'ELIGIBLE') throw new ApiError(409, 'Khoản này không thể tạm giữ')
  item.status = 'ON_HOLD'
  item.hold_reason = reason.trim()
  item.approvals = []
  item.proposer_is_session = false
  kpis.pending_payout_amount -= item.net_amount
  kpis.pending_payout_count -= 1
  kpis.held_amount += item.net_amount
  kpis.held_count += 1
  return detail(item)
}

// ---------------------------------------------------------------------------
// Đối soát COD: 18 đơn chưa đối soát (1 đơn lệch tiền) + 142 đơn đã đối soát
// ---------------------------------------------------------------------------
const CARRIERS: { name: string; prefix: string }[] = [
  { name: 'GHN', prefix: 'GHN-VN' },
  { name: 'GHTK', prefix: 'GHTK-S' },
  { name: 'Viettel Post', prefix: 'VTP' },
]
const COD_SELLERS = ['Vũ Hoàng Nam', 'Nguyễn Thùy Linh', 'Đỗ Gia Huy', 'Bùi Văn Hào', 'Phan Bảo Trâm', 'Lê Khang', ...SELLERS]

const codOrders: CodOrder[] = []
{
  let seed = 11
  const next = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
  let tracking = 904123
  const make = (i: number, status: CodOrder['status'], daysAgo: number): CodOrder => {
    const carrier = i < 6 ? CARRIERS[0] : CARRIERS[Math.floor(next() * CARRIERS.length)]
    const cod_amount = Math.round(5 + next() * 60) * 50_000
    tracking += 1 + Math.floor(next() * 6)
    const delivered = loadedAt - daysAgo * DAY_MIN * 60_000 - Math.floor(next() * 600) * 60_000
    return {
      order_id: `ord-${88192 + i}`,
      tracking_code: `${carrier.prefix}-${tracking}`,
      carrier: carrier.name,
      seller_name: COD_SELLERS[i % COD_SELLERS.length],
      delivered_at: new Date(delivered).toISOString(),
      cod_amount,
      received_amount: status === 'MISMATCH' ? cod_amount - 200_000 : cod_amount,
      status,
      reconciled_at: status === 'RECONCILED' ? new Date(delivered + 3 * DAY_MIN * 60_000).toISOString() : null,
    }
  }
  for (let i = 0; i < 18; i++) codOrders.push(make(i, i === 4 ? 'MISMATCH' : 'PENDING', 1 + Math.floor(i / 2)))
  for (let i = 18; i < 160; i++) codOrders.push(make(i, 'RECONCILED', 4 + Math.floor((i - 18) / 4)))
}

const isoDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso))

export async function listCodOrders(params: CodListParams): Promise<CodListResponse> {
  await mockDelay()
  const q = normalize(params.q?.trim() ?? '')
  const size = Math.min(Math.max(params.size ?? 10, 1), 100)
  const tab: CodTab = params.tab ?? 'PENDING'
  const base = codOrders.filter((o) => {
    const day = isoDay(o.delivered_at)
    return (
      (!params.from || day >= params.from) &&
      (!params.to || day <= params.to) &&
      (!q || normalize(`${o.tracking_code} ${o.seller_name}`).includes(q))
    )
  })
  const inTab = (o: CodOrder, t: CodTab) => (t === 'RECONCILED' ? o.status === 'RECONCILED' : o.status !== 'RECONCILED')
  const rows = base.filter((o) => inTab(o, tab)).sort((a, b) => Date.parse(a.delivered_at) - Date.parse(b.delivered_at))
  if (tab === 'RECONCILED') rows.reverse()
  const total_pages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(Math.max(params.page ?? 1, 1), total_pages)
  return {
    data: rows.slice((page - 1) * size, page * size).map((o) => ({ ...o })),
    pagination: { page, size, total_items: rows.length, total_pages },
    counts: { PENDING: base.filter((o) => inTab(o, 'PENDING')).length, RECONCILED: base.filter((o) => inTab(o, 'RECONCILED')).length },
  }
}

export async function reconcileCodOrders(orderIds: string[]): Promise<CodReconcileResult> {
  await mockDelay()
  if (orderIds.length === 0) throw new ApiError(400, 'Chưa chọn đơn nào')
  const orders = orderIds.map((id) => codOrders.find((o) => o.order_id === id))
  if (orders.some((o) => !o)) throw new ApiError(404, 'Không tìm thấy đơn COD')
  if (orders.some((o) => o!.status === 'MISMATCH')) throw new ApiError(409, 'Có đơn đang lệch tiền, cần xác minh trước khi đối soát')
  if (orders.some((o) => o!.status === 'RECONCILED')) throw new ApiError(409, 'Có đơn đã được đối soát trước đó')
  const now = new Date().toISOString()
  let amount = 0
  for (const o of orders) {
    o!.status = 'RECONCILED'
    o!.reconciled_at = now
    amount += o!.received_amount
  }
  kpis.cod_pending_amount = Math.max(0, kpis.cod_pending_amount - amount)
  kpis.cod_pending_orders = Math.max(0, kpis.cod_pending_orders - orders.length)
  return { reconciled_count: orders.length, reconciled_amount: amount }
}

// ---------------------------------------------------------------------------
// Ghi hoàn tiền: khiếu nại trả hàng đã chấp nhận (bản ghi mô phỏng, không chuyển tiền thật)
// ---------------------------------------------------------------------------
const refundClaims: RefundClaim[] = [
  {
    claim_id: 'clm-2026-081',
    buyer_name: 'Hoàng Hải Yến',
    product_name: 'Đồng hồ Seiko Presage Cocktail Time',
    payment_method_label: 'VNPAY - Thẻ ghi nợ Quốc tế',
    order_value: 1_250_000,
    proposed_amount: 1_250_000,
    resolution_note: 'Chấp nhận khiếu nại do sản phẩm lỗi kỹ thuật sau giám định, hoàn 100% tiền hàng.',
    accepted_at: agoMs(90),
  },
  {
    claim_id: 'clm-2026-079',
    buyer_name: 'Phạm Minh Đức',
    product_name: 'Túi Louis Vuitton Speedy 25',
    payment_method_label: 'Ví BLUEMOON',
    order_value: 3_600_000,
    proposed_amount: 3_600_000,
    resolution_note: 'Sản phẩm không đúng mô tả (sai màu da), người mua đã gửi trả hàng.',
    accepted_at: agoMs(240),
  },
  {
    claim_id: 'clm-2026-075',
    buyer_name: 'Đặng Thu Hà',
    product_name: 'Bộ ấm chén men lam',
    payment_method_label: 'COD - Tiền mặt khi nhận hàng',
    order_value: 1_200_000,
    proposed_amount: 850_000,
    resolution_note: 'Một chén bị nứt khi giao, hoàn một phần tương ứng giá trị hư hỏng.',
    accepted_at: agoMs(600),
  },
  {
    claim_id: 'clm-2026-072',
    buyer_name: 'Nguyễn Quang Khải',
    product_name: 'Bút Pelikan Souverän M800',
    payment_method_label: 'VNPAY - Thẻ ATM nội địa',
    order_value: 2_100_000,
    proposed_amount: 2_100_000,
    resolution_note: 'Ngòi bút bị cong khi nhận hàng, chấp nhận trả hàng và hoàn toàn bộ.',
    accepted_at: agoMs(1_440),
  },
]
let refundSeq = 4

export async function listRefundClaims(): Promise<RefundClaim[]> {
  await mockDelay()
  return refundClaims.map((c) => ({ ...c }))
}

export async function recordRefund(payload: RecordRefundPayload): Promise<RefundRecord> {
  await mockDelay()
  const index = refundClaims.findIndex((c) => c.claim_id === payload.claim_id)
  if (index < 0) throw new ApiError(404, 'Khiếu nại không còn chờ ghi hoàn tiền')
  const claim = refundClaims[index]
  if (!Number.isInteger(payload.amount) || payload.amount <= 0) throw new ApiError(400, 'Số tiền hoàn phải lớn hơn 0')
  if (payload.amount > claim.order_value) throw new ApiError(400, 'Số tiền hoàn không được vượt quá giá trị đơn.')
  refundClaims.splice(index, 1)
  return {
    refund_id: `ref-2026-${String(++refundSeq).padStart(3, '0')}`,
    claim_id: claim.claim_id,
    buyer_name: claim.buyer_name,
    amount: payload.amount,
    status: 'REFUNDED',
    recorded_at: new Date().toISOString(),
  }
}

// ---------------------------------------------------------------------------
// Báo cáo doanh thu: số liệu theo ngày sinh cố định theo ngày (cùng ngày luôn ra cùng số)
// ---------------------------------------------------------------------------
/** Sàn bắt đầu ghi nhận doanh thu từ ngày này; trước đó và sau hôm nay không có dữ liệu */
const REVENUE_START = '2026-01-01'
const DAY_MS = 86_400_000
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const fromDay = (day: string) => Date.parse(`${day}T00:00:00Z`)

function revenueOf(day: string): RevenueDay | null {
  if (day < REVENUE_START || day > isoDay(new Date().toISOString())) return null
  const h = hashOf(day)
  const r = (k: number) => ((h * k) % 997) / 997
  const weekend = [0, 6].includes(new Date(fromDay(day)).getUTCDay())
  const round = (n: number) => Math.round(n / 100_000) * 100_000
  const direct_fee = round(14_000_000 + r(7) * 18_000_000)
  const auction_commission = round((30_000_000 + r(13) * 52_000_000) * (weekend ? 1.15 : 1))
  const consignment_fee = round(6_000_000 + r(31) * 12_000_000)
  return { date: day, direct_fee, auction_commission, consignment_fee, total: direct_fee + auction_commission + consignment_fee }
}

function sumRange(from: string, to: string) {
  const days: RevenueDay[] = []
  for (let t = fromDay(from); t <= fromDay(to); t += DAY_MS) {
    const d = revenueOf(toDay(t))
    if (d) days.push(d)
  }
  const sum = (k: keyof Omit<RevenueDay, 'date'>) => days.reduce((s, d) => s + d[k], 0)
  return { days, direct_fee: sum('direct_fee'), auction_commission: sum('auction_commission'), consignment_fee: sum('consignment_fee'), total: sum('total') }
}

export async function getRevenueReport(params: { from: string; to: string }): Promise<RevenueReport> {
  await mockDelay()
  const valid = /^\d{4}-\d{2}-\d{2}$/
  if (!valid.test(params.from) || !valid.test(params.to) || params.from > params.to) throw new ApiError(400, 'Khoảng thời gian không hợp lệ')
  const length = (fromDay(params.to) - fromDay(params.from)) / DAY_MS + 1
  if (length > 366) throw new ApiError(400, 'Khoảng thời gian tối đa 1 năm')
  const cur = sumRange(params.from, params.to)
  const prev = sumRange(toDay(fromDay(params.from) - length * DAY_MS), toDay(fromDay(params.from) - DAY_MS))
  const metric = (k: 'total' | 'direct_fee' | 'auction_commission' | 'consignment_fee'): RevenueMetric => ({
    value: cur[k],
    change: prev[k] ? (cur[k] - prev[k]) / prev[k] : null,
  })
  return {
    from: params.from,
    to: params.to,
    total: metric('total'),
    direct_fee: metric('direct_fee'),
    auction_commission: metric('auction_commission'),
    consignment_fee: metric('consignment_fee'),
    daily: cur.days,
  }
}

// ---------------------------------------------------------------------------
// Xác minh lỗi cổng thanh toán: người thắng chưa thanh toán trong 24 giờ, có giao dịch lỗi
// ---------------------------------------------------------------------------
/** Gia hạn thêm khi xác định do lỗi cổng (đề xuất) */
const GATEWAY_EXTENSION_HOURS = 12
const inMin = (m: number) => new Date(loadedAt + m * 60_000).toISOString()
/** [phút trước, cổng, mã lỗi, lý do, vnp_ResponseCode, kênh] */
const attemptsFor = (net: number, list: [number, string, string, string, (string | null)?, string?][]) =>
  list.map(([minutesAgo, gateway, error_code, reason, response_code = null, channel = 'VNPAY'], i) => ({
    attempt_no: i + 1,
    at: agoMs(minutesAgo),
    gateway,
    error_code,
    amount: net,
    reason,
    response_code,
    channel,
  }))

const gatewayCases: GatewayCase[] = [
  {
    case_id: 'lot-2026-8812',
    product_name: 'Đồng hồ Rolex Cosmograph Daytona',
    hammer_price: 780_000_000,
    deposit: 60_000_000,
    winner_alias: 'Bidder ***123',
    deadline_at: inMin(85),
    status: 'PENDING',
    attempts: attemptsFor(720_000_000, [
      [180, 'VNPAY', 'ERR_USER_CANCELLED', 'Khởi tạo QR, người dùng đóng trình duyệt thanh toán.', '24', 'VNPAY QR'],
      [135, 'VNPAY', 'ERR_BANK_TIMEOUT', 'Ngân hàng phát hành thẻ không phản hồi (Bank Timeout).', '91', 'Thẻ quốc tế'],
      [40, 'VNPAY', 'ERR_GATEWAY_504_TIMEOUT', 'DB connection pool exhaustion trên gateway, webhook callback trả HTTP 504.', '99', 'Chuyển khoản VNPAY-IPN'],
    ]),
    winner_tier: 'Titanium VIP',
    reputation_score: 100,
    original_deadline_at: inMin(85),
    extension_hours: GATEWAY_EXTENSION_HOURS,
    account_hold: { amount: 720_000_000, ipn_status: 'PENDING_HANDSHAKE' },
    decided_by: null,
    decided_at: null,
    decision_note: null,
  },
  {
    case_id: 'lot-2026-8798',
    product_name: 'Nhẫn kim cương Fancy Yellow 3.2ct',
    hammer_price: 4_250_000_000,
    deposit: 400_000_000,
    winner_alias: 'Bidder ***587',
    deadline_at: inMin(522),
    status: 'PENDING',
    attempts: attemptsFor(3_850_000_000, [
      [300, 'VNPAY', 'ERR_LIMIT_EXCEEDED', 'Vượt hạn mức giao dịch trong ngày của thẻ.', '65', 'Thẻ nội địa'],
      [95, 'VNPAY', 'ERR_GATEWAY_TIMEOUT', 'Cổng thanh toán phản hồi quá thời gian chờ (Timeout).', '99', 'VNPAY QR'],
    ]),
    winner_tier: 'Platinum',
    reputation_score: 96,
    original_deadline_at: inMin(522),
    extension_hours: GATEWAY_EXTENSION_HOURS,
    account_hold: null,
    decided_by: null,
    decided_at: null,
    decision_note: null,
  },
  {
    case_id: 'lot-2026-8822',
    product_name: 'Bình tỳ bà men lam thời Lê',
    hammer_price: 450_000_000,
    deposit: 45_000_000,
    winner_alias: 'Bidder ***042',
    deadline_at: inMin(18),
    status: 'GATEWAY_ERROR',
    attempts: attemptsFor(405_000_000, [[210, 'VNPAY', 'ERR_GATEWAY_503_UNAVAILABLE', 'Cổng VNPAY bảo trì đột xuất.', null, 'VNPAY QR']]),
    winner_tier: 'Gold VIP',
    reputation_score: 100,
    original_deadline_at: inMin(18 - GATEWAY_EXTENSION_HOURS * 60),
    extension_hours: GATEWAY_EXTENSION_HOURS,
    account_hold: null,
    decided_by: 'Phạm Quốc Bảo',
    decided_at: agoMs(60),
    decision_note: 'VNPAY xác nhận sự cố bảo trì đột xuất 13:00–14:30.',
  },
  {
    case_id: 'lot-2026-8810',
    product_name: 'Tranh lụa "Thiếu nữ bên hoa sen"',
    hammer_price: 320_000_000,
    deposit: 30_000_000,
    winner_alias: 'Bidder ***916',
    deadline_at: agoMs(30),
    status: 'NOT_GATEWAY_ERROR',
    attempts: attemptsFor(290_000_000, [
      [700, 'VNPAY', 'ERR_INSUFFICIENT_FUNDS', 'Số dư tài khoản không đủ.', '51', 'Thẻ nội địa'],
      [400, 'VNPAY', 'ERR_CARD_DECLINED', 'Ngân hàng phát hành từ chối giao dịch.', '91', 'Thẻ quốc tế'],
    ]),
    winner_tier: null,
    reputation_score: 72,
    original_deadline_at: agoMs(30),
    extension_hours: GATEWAY_EXTENSION_HOURS,
    account_hold: null,
    decided_by: 'Phạm Quốc Bảo',
    decided_at: agoMs(240),
    decision_note: 'Lỗi do thẻ của người mua, cổng hoạt động bình thường.',
  },
]

export async function listGatewayCases(): Promise<GatewayCase[]> {
  await mockDelay()
  return gatewayCases.map((c) => ({ ...c, attempts: c.attempts.map((a) => ({ ...a })) }))
}

export async function verifyGatewayCase(caseId: string, payload: { verdict: GatewayVerdict; note: string }): Promise<GatewayCase> {
  await mockDelay()
  const c = gatewayCases.find((x) => x.case_id === caseId)
  if (!c) throw new ApiError(404, 'Không tìm thấy phiên cần xác minh')
  if (c.status !== 'PENDING') throw new ApiError(409, 'Phiên này đã được xác minh')
  if (Date.parse(c.deadline_at) <= Date.now()) throw new ApiError(409, 'Đã quá hạn thanh toán, không thể xác minh')
  c.status = payload.verdict
  c.decided_by = me().name
  c.decided_at = new Date().toISOString()
  c.decision_note = payload.note.trim() || null
  if (payload.verdict === 'GATEWAY_ERROR') c.deadline_at = new Date(Date.parse(c.deadline_at) + GATEWAY_EXTENSION_HOURS * 3_600_000).toISOString()
  return { ...c, attempts: c.attempts.map((a) => ({ ...a })) }
}
