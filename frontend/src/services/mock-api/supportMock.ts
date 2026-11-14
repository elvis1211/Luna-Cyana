// =============================================================================
// MOCK API — Staff SUPPORT (CSKH): khiếu nại trả hàng & hoàn tiền (dùng khi VITE_USE_MOCK_API=true)
//   Tài khoản demo: support@gmail.com / Abc@1234
// =============================================================================
import catWatch from '../../assets/luna/cat-watch.jpg'
import catAntique from '../../assets/luna/cat-antique.jpg'
import catJewelry from '../../assets/luna/cat-jewelry.jpg'
import type {
  Complaint,
  ComplaintDetail,
  ComplaintListParams,
  ComplaintListResponse,
  ComplaintReason,
  ComplaintStatus,
  ReturnShipment,
  SupportDashboard,
} from '../../types/support'
import { ApiError } from '../apiError'
import { getMockSessionUser } from './authMock'
import { startOfTodayVn } from '../../utils/reviewConfig'
import { mockDelay } from './mockUtils'

const loadedAt = Date.now()
const agoMs = (minutes: number) => new Date(loadedAt - minutes * 60_000).toISOString()

const PRODUCTS = [
  'Đồng hồ Patek Philippe Calatrava 5227G',
  'Lọ gốm hoa lam Bát Tràng thế kỷ XIX',
  'Vòng ngọc phỉ thúy Myanmar A-grade',
  'Bộ chén trà tử sa Nghi Hưng dáng Tây Thi',
  'Tranh sơn mài Phố Cổ Hà Nội 1985',
  'Tượng Phật Di Lặc gỗ hương thế kỷ 20',
  'Bút máy Montblanc Meisterstück 149',
  'Đĩa sứ men lam Khang Hy',
  'Túi Hermès Kelly 28 da Togo',
  'Máy ảnh Leica M6 bản kỷ niệm',
  'Nhẫn kim cương GIA 1.02ct',
  'Đồng hồ Omega Speedmaster Moonwatch',
]

const BUYERS = [
  'Hoàng Thu Thảo',
  'Phan Bảo Trâm',
  'Nguyễn Văn Hiển',
  'Lê Minh Khang',
  'Trần Vĩnh Hưng',
  'Đỗ Gia Huy',
  'Vũ Ngọc Ánh',
  'Bùi Quốc Bảo',
  'Đặng Thanh Tâm',
  'Ngô Hải Đăng',
  'Phạm Khánh Linh',
]

const REASONS: ComplaintReason[] = ['DEFECTIVE', 'DAMAGED', 'NOT_AS_DESCRIBED', 'MISSING_PARTS', 'DEFECTIVE', 'DAMAGED']

let seq = 94
function make(status: ComplaintStatus, createdMinutesAgo: number, updatedMinutesAgo: number): Complaint {
  const n = seq--
  // Thứ tự xoay vòng bắt đầu từ khiếu nại mới nhất nên 6 yêu cầu đầu khớp mockup
  const i = 94 - n
  return {
    complaint_id: `clm-2026-${String(n).padStart(3, '0')}`,
    product_name: PRODUCTS[i % PRODUCTS.length],
    reason: REASONS[i % REASONS.length],
    buyer_name: BUYERS[i % BUYERS.length],
    status,
    created_at: agoMs(createdMinutesAgo),
    updated_at: agoMs(updatedMinutesAgo),
  }
}

/** Phút đã trôi qua từ 0h hôm nay (giờ VN) — để khoản "hoàn tất hôm nay" luôn nằm trong ngày */
const minutesSinceMidnight = Math.max(1, Math.floor((loadedAt - Date.parse(startOfTodayVn(loadedAt))) / 60_000))

const complaints: Complaint[] = [
  // 18 yêu cầu chờ tiếp nhận — 6 cái đầu khớp mockup (10 phút, 28 phút, 45 phút, 1 giờ, 2 giờ, 3 giờ)
  ...[10, 28, 45, 60, 120, 180, 210, 260, 320, 380, 450, 520, 600, 700, 820, 960, 1100, 1300].map((m) => make('NEW', m, m)),
  // 7 kiện đang gửi về kho
  ...[1500, 1700, 1900, 2300, 2700, 3100, 3600].map((m) => make('AWAITING_RETURN', m, m - 600)),
  // 4 khiếu nại bị từ chối
  ...[2000, 2600, 3300, 4200].map((m) => make('REJECTED', m, m - 400)),
  // 12 khiếu nại hoàn tiền xong trong hôm nay
  ...Array.from({ length: 12 }, (_, i) => {
    const done = Math.floor((minutesSinceMidnight * i) / 12)
    return make('REFUNDED', 5000 + i * 300, done)
  }),
  // Hoàn tiền các ngày trước
  ...[7000, 8600, 10_200].map((m) => make('REFUNDED', m, m - 2880)),
]

const STATUSES: ComplaintStatus[] = ['NEW', 'AWAITING_RETURN', 'REJECTED', 'REFUNDED']
const byNewest = (a: Complaint, b: Complaint) => Date.parse(b.created_at) - Date.parse(a.created_at)

export async function getSupportDashboard(): Promise<SupportDashboard> {
  await mockDelay()
  const today = Date.parse(startOfTodayVn())
  const count = (s: ComplaintStatus) => complaints.filter((c) => c.status === s).length
  return {
    kpis: {
      new_count: count('NEW'),
      awaiting_return_count: count('AWAITING_RETURN'),
      rejected_count: count('REJECTED'),
      refunded_today_count: complaints.filter((c) => c.status === 'REFUNDED' && Date.parse(c.updated_at) >= today).length,
    },
    latest: complaints.filter((c) => c.status === 'NEW').sort(byNewest).slice(0, 6).map((c) => ({ ...c })),
  }
}

export async function listComplaints(params: ComplaintListParams): Promise<ComplaintListResponse> {
  await mockDelay()
  const q = params.q?.trim().toLocaleLowerCase('vi') ?? ''
  const matched = q
    ? complaints.filter((c) => c.product_name.toLocaleLowerCase('vi').includes(q) || c.buyer_name.toLocaleLowerCase('vi').includes(q))
    : complaints
  const counts = Object.fromEntries(STATUSES.map((s) => [s, matched.filter((c) => c.status === s).length])) as Record<ComplaintStatus, number>
  const data = (params.status ? matched.filter((c) => c.status === params.status) : matched).slice().sort(byNewest)
  return { data: data.map((c) => ({ ...c })), counts }
}

// ---------------------------------------------------------------------------
// Chi tiết khiếu nại (đề xuất): minh chứng, vận đơn GHN hoàn hàng, giá trị hoàn
// ---------------------------------------------------------------------------
const H = 3_600_000
const STATEMENT: Record<ComplaintReason, [string, string]> = {
  DAMAGED: ['Hiện vật có vết xước sâu khoảng 2mm trên mặt kính, không được ghi nhận trong biên bản giám định tình trạng của phiên đấu giá. Tem niêm phong đáy hộp vẫn còn nguyên khi nhận.', 'Xước / hư hại bề mặt'],
  DEFECTIVE: ['Sản phẩm không hoạt động đúng như mô tả ngay khi mở hộp; đã thử theo hướng dẫn nhưng lỗi vẫn lặp lại.', 'Lỗi kỹ thuật'],
  NOT_AS_DESCRIBED: ['Màu sắc và kích thước thực tế khác rõ rệt so với ảnh và thông số trong tin đăng.', 'Không đúng mô tả'],
  MISSING_PARTS: ['Hộp và giấy chứng nhận đi kèm theo mô tả không có trong kiện hàng.', 'Thiếu phụ kiện'],
}
const PRICE = [85_000_000, 42_000_000, 120_000_000, 18_500_000, 64_000_000]
const details = new Map<string, Pick<ComplaintDetail, 'decision' | 'shipment'>>()

function shipmentFor(c: Complaint, acceptedAt: number): ReturnShipment {
  const t = (h: number) => new Date(acceptedAt + h * H).toISOString()
  const now = Date.now()
  const events = [
    { at: t(2), title: 'Bưu tá đã lấy kiện hàng', detail: 'Người mua bàn giao kiện kèm hộp gốc và tem niêm phong.', done: false },
    { at: t(6), title: 'Đang trung chuyển', detail: 'Kiện đã rời bưu cục và đang về trung tâm khai thác.', done: false },
    { at: t(30), title: 'Giao tới kho BLUEMOON', detail: 'Bàn giao bộ phận kiểm định để đối chiếu vết lỗi.', done: false },
  ].map((e) => ({ ...e, done: Date.parse(e.at) <= now }))
  const last = [...events].reverse().find((e) => e.done)
  return {
    carrier: 'GHN',
    tracking_code: `GHN${c.complaint_id.replace(/\D/g, '').slice(-6)}RT`,
    status_label: last ? last.title : 'Chờ lấy hàng',
    eta: t(30),
    events: events.slice().reverse(),
  }
}

function detailOf(c: Complaint): ComplaintDetail {
  const i = Number(c.complaint_id.replace(/\D/g, '').slice(-3)) || 0
  const created = Date.parse(c.created_at)
  const delivered = created - 2 * 24 * H
  const extra = details.get(c.complaint_id)
  const hammer = PRICE[i % PRICE.length]
  const shipping = 1_200_000
  const decided = c.status !== 'NEW'
  const decision =
    extra?.decision ??
    (decided
      ? {
          verdict: c.status === 'REJECTED' ? ('REJECTED' as const) : ('ACCEPTED' as const),
          by: 'Minh Trang',
          at: c.updated_at,
          note:
            c.status === 'REJECTED'
              ? 'Video mở hộp bị cắt ghép, không đủ căn cứ xác định lỗi phát sinh trước khi giao.'
              : 'Đối chiếu video đóng gói tại kho và video mở hộp liên tục của khách: tem niêm phong còn nguyên, lỗi không có trong biên bản giám định. Chấp thuận trả hàng về kho để giám định lại.',
        }
      : null)
  return {
    ...c,
    buyer_tier: i % 3 === 0 ? 'Gold VIP' : null,
    statement: STATEMENT[c.reason][0],
    defect_label: STATEMENT[c.reason][1],
    seal_intact: c.reason !== 'MISSING_PARTS',
    channel: 'Ứng dụng di động',
    delivered_at: new Date(delivered).toISOString(),
    window_ends_at: new Date(delivered + 7 * 24 * H).toISOString(),
    evidence: [
      { name: 'can-canh-vet-xuoc.jpg', url: catWatch, type: 'IMAGE', caption: 'Cận cảnh vết lỗi' },
      { name: 'goc-nghieng.jpg', url: catJewelry, type: 'IMAGE', caption: 'Góc nghiêng dưới đèn' },
      { name: 'tem-niem-phong.jpg', url: catAntique, type: 'IMAGE', caption: 'Tem niêm phong đáy hộp' },
      { name: 'video-mo-hop.mp4', url: catWatch, type: 'VIDEO', caption: 'Video mở hộp liên tục (03:42)' },
    ],
    decision,
    shipment: extra?.shipment ?? (c.status === 'AWAITING_RETURN' || c.status === 'REFUNDED' ? shipmentFor(c, Date.parse(decision?.at ?? c.updated_at)) : null),
    refund: { hammer_price: hammer, shipping_fee: shipping, storage_fee: 0, total: hammer + shipping, method: 'Hoàn về ví BLUEMOON' },
  }
}

function findComplaint(id: string) {
  const c = complaints.find((x) => x.complaint_id === id)
  if (!c) throw new ApiError(404, 'Không tìm thấy khiếu nại')
  return c
}

const staffName = () => getMockSessionUser()?.full_name ?? 'Nhân viên CSKH'

export async function getComplaint(id: string): Promise<ComplaintDetail> {
  await mockDelay()
  return detailOf(findComplaint(id))
}

export async function acceptComplaint(id: string, note: string): Promise<ComplaintDetail> {
  await mockDelay()
  const c = findComplaint(id)
  if (c.status !== 'NEW') throw new ApiError(409, 'Khiếu nại đã được xử lý')
  if (note.trim().length < 20) throw new ApiError(400, 'Căn cứ giải quyết tối thiểu 20 ký tự')
  if (Date.parse(detailOf(c).window_ends_at) < Date.now()) throw new ApiError(409, 'Đã quá hạn 7 ngày khiếu nại')
  const now = Date.now()
  c.status = 'AWAITING_RETURN'
  c.updated_at = new Date(now).toISOString()
  details.set(id, { decision: { verdict: 'ACCEPTED', by: staffName(), at: c.updated_at, note: note.trim() }, shipment: shipmentFor(c, now) })
  return detailOf(c)
}

export async function rejectComplaint(id: string, reason: string): Promise<ComplaintDetail> {
  await mockDelay()
  const c = findComplaint(id)
  if (c.status !== 'NEW') throw new ApiError(409, 'Khiếu nại đã được xử lý')
  if (!reason.trim()) throw new ApiError(400, 'Vui lòng nhập lý do từ chối')
  c.status = 'REJECTED'
  c.updated_at = new Date().toISOString()
  details.set(id, { decision: { verdict: 'REJECTED', by: staffName(), at: c.updated_at, note: reason.trim() }, shipment: null })
  return detailOf(c)
}

export async function refreshReturnShipment(id: string): Promise<ComplaintDetail> {
  await mockDelay()
  const c = findComplaint(id)
  const d = detailOf(c)
  if (!d.shipment) throw new ApiError(409, 'Khiếu nại chưa có vận đơn hoàn')
  const acceptedAt = Date.parse(d.decision?.at ?? c.updated_at)
  details.set(id, { decision: d.decision, shipment: shipmentFor(c, acceptedAt) })
  return detailOf(c)
}
