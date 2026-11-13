// =============================================================================
// MOCK API — Staff SUPPORT (CSKH): khiếu nại trả hàng & hoàn tiền (dùng khi VITE_USE_MOCK_API=true)
//   Tài khoản demo: support@gmail.com / Abc@1234
// =============================================================================
import type { Complaint, ComplaintListParams, ComplaintListResponse, ComplaintReason, ComplaintStatus, SupportDashboard } from '../../types/support'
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
