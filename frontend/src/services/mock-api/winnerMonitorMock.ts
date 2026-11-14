// Mock API — Theo dõi người thắng thanh toán trong 24 giờ.
import catWatch from '../../assets/luna/cat-watch.jpg'
import catJewelry from '../../assets/luna/cat-jewelry.jpg'
import catAntique from '../../assets/luna/cat-antique.jpg'
import catCard from '../../assets/luna/cat-card.jpg'
import catPerfume from '../../assets/luna/cat-perfume.jpg'
import catArt from '../../assets/luna/cat-art.jpg'
import catCamera from '../../assets/luna/cat-camera.jpg'
import catMusic from '../../assets/luna/cat-music.jpg'
import catFigure from '../../assets/luna/cat-figure.jpg'
import { ApiError } from '../apiError'
import type { MonitorStatus, TimelineEvent, WinnerDetail, WinnerRow, WinnerMonitorList, WinnerMonitorParams } from '../../types/winnerMonitor'
import { mockDelay } from './mockUtils'

const H = 3_600_000
const NOW = Date.now()
const at = (hoursFromNow: number) => new Date(NOW + hoursFromNow * H).toISOString()
const vnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)} đ`

type Seed = [string, string, string, string | null, number, number, number, MonitorStatus, boolean?]
// [mã phiên, tên, ảnh, hạng, giá chốt, cọc, số giờ trước khi chốt, trạng thái, bị phạt]
const SEEDS: Seed[] = [
  ['AUC-8812', 'Patek Philippe Grandmaster Chime 6300G', catWatch, 'Kim cương VIP', 78_500_000_000, 150_000_000, 18, 'FLAGGED'],
  ['AUC-8809', 'Nhẫn phỉ thuý Hoàng gia Imperial Jadeite', catJewelry, 'Bạch kim', 34_200_000_000, 100_000_000, 6, 'AWAITING_PAYMENT'],
  ['AUC-8805', 'Bình gốm lam Huế cung đình thời Nguyễn', catAntique, 'Vàng VIP', 19_800_000_000, 50_000_000, 21, 'AWAITING_PAYMENT'],
  ['AUC-8798', 'Đồng tiền vàng La Mã cổ Aureus Augustus', catCard, 'Kim cương VIP', 8_900_000_000, 50_000_000, 9, 'PAID'],
  ['AUC-8780', 'Rượu Single Malt Karuizawa 1965', catPerfume, null, 4_600_000_000, 100_000_000, 30, 'TRANSACTION_NOT_COMPLETED', true],
  ['AUC-8777', 'Tranh lụa "Thiếu nữ bên hoa sen"', catArt, 'Vàng VIP', 2_400_000_000, 30_000_000, 3, 'AWAITING_PAYMENT'],
  ['AUC-8771', 'Leica M3 Double Stroke 1954', catCamera, 'Bạch kim', 860_000_000, 20_000_000, 12, 'PAID'],
  ['AUC-8766', 'Đàn violin Stainer 1680', catMusic, null, 3_100_000_000, 40_000_000, 27, 'TRANSACTION_NOT_COMPLETED'],
  ['AUC-8760', 'Tượng đồng Phật Bà thời Lê', catFigure, 'Vàng VIP', 1_250_000_000, 25_000_000, 15, 'AWAITING_PAYMENT'],
]
const NAMES = ['Nguyễn H. Nam', 'Trần M. Anh', 'Lê Q. Bảo', 'Phạm T. Hà', 'Võ Đ. Khoa', 'Đặng N. Linh', 'Bùi V. Hào', 'Hồ T. Vy', 'Ngô Đ. Tâm']

function timeline(s: Seed, closed: string, due: string, status: MonitorStatus): TimelineEvent[] {
  const [, , , , price, deposit] = s
  const c = Date.parse(closed)
  const t = (h: number) => new Date(c + h * H).toISOString()
  const ev: TimelineEvent[] = [
    { at: closed, label: 'Chốt phiên', description: `Phiên kết thúc, giá chốt ${vnd(price)}. Cọc ${vnd(deposit)} chuyển sang chờ cấn trừ.`, tone: 'ok' },
    { at: t(0.01), label: 'Thông báo tự động', description: 'Đã gửi thông báo thắng đấu giá (email + push) kèm liên kết thanh toán.', tone: 'ok' },
  ]
  if (Date.parse(t(2.5)) < NOW) ev.push({ at: t(2.5), label: 'Người thắng mở đơn', description: 'Người thắng xem trang thanh toán đơn hàng.', tone: 'info' })
  if (status === 'PAID') ev.push({ at: t(4), label: 'Đã thanh toán', description: `VNPAY xác nhận thanh toán ${vnd(price - deposit)}. Đơn chuyển sang chờ bàn giao.`, tone: 'ok' })
  if (status !== 'PAID' && Date.parse(t(6)) < NOW) ev.push({ at: t(6), label: 'Nhắc hạn (còn 18 giờ)', description: 'Đã gửi nhắc thanh toán qua email và SMS.', tone: 'warn' })
  if (status === 'FLAGGED') ev.push({ at: t(14), label: 'Lỗi cổng thanh toán', description: 'Lần thanh toán bằng thẻ quốc tế nhận IPN timeout từ VNPAY; tiền chưa ghi nhận.', tone: 'bad' })
  if (status === 'TRANSACTION_NOT_COMPLETED')
    ev.push({ at: due, label: 'Hết hạn 24 giờ', description: `Không thanh toán đúng hạn. Tịch thu cọc ${vnd(deposit)} (DEPOSIT_FORFEIT), giao dịch không hoàn tất.`, tone: 'bad' })
  return ev
}

const rows: WinnerDetail[] = SEEDS.map((s, i) => {
  const [id, name, img, tier, price, deposit, hoursAgo, status, penalized] = s
  const closed = at(-hoursAgo)
  const due = new Date(Date.parse(closed) + 24 * H).toISOString()
  return {
    auction_id: id,
    product_name: name,
    image_url: img,
    winner_display: NAMES[i],
    winner_tier: tier,
    winner_penalized: Boolean(penalized),
    hammer_price: price,
    deposit,
    remaining_amount: price - deposit,
    closed_at: closed,
    payment_due_at: due,
    paid_at: status === 'PAID' ? new Date(Date.parse(closed) + 4 * H).toISOString() : null,
    status,
    flag:
      status === 'FLAGGED'
        ? { raised_by: 'Mai Linh (Tài chính)', raised_at: new Date(Date.parse(closed) + 14.2 * H).toISOString(), note: 'Tạm dừng hạn phạt quá hạn, không trừ uy tín cho tới khi Tài chính đối soát xong kết quả IPN của VNPAY.' }
        : null,
    timeline: timeline(s, closed, due, status),
  }
})

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
const vnDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

export async function listWinnerPayments(params: WinnerMonitorParams = {}): Promise<WinnerMonitorList> {
  await mockDelay()
  const kw = params.keyword?.trim().toLowerCase()
  const base = rows.filter((r) => !kw || r.product_name.toLowerCase().includes(kw) || r.winner_display.toLowerCase().includes(kw) || r.auction_id.toLowerCase().includes(kw))
  const filtered = base.filter((r) => !params.status || r.status === params.status)
  const size = params.size ?? 5
  const total_pages = Math.max(1, Math.ceil(filtered.length / size))
  const page = Math.min(Math.max(1, params.page ?? 1), total_pages)
  const by = (s: MonitorStatus) => rows.filter((r) => r.status === s)
  return {
    data: structuredClone(filtered.slice((page - 1) * size, page * size)).map((r): WinnerRow => {
      const row: Partial<WinnerDetail> = { ...r }
      delete row.flag
      delete row.timeline
      return row as WinnerRow
    }),
    pagination: { page, size, total_items: filtered.length, total_pages },
    summary: {
      awaiting: by('AWAITING_PAYMENT').length,
      awaiting_amount: by('AWAITING_PAYMENT').reduce((s, r) => s + r.remaining_amount, 0),
      paid_today: by('PAID').filter((r) => r.paid_at && vnDay(r.paid_at) === today()).length,
      not_completed: by('TRANSACTION_NOT_COMPLETED').length,
      forfeited_amount: by('TRANSACTION_NOT_COMPLETED').reduce((s, r) => s + r.deposit, 0),
      flagged: by('FLAGGED').length,
    },
    counts: {
      all: base.length,
      AWAITING_PAYMENT: base.filter((r) => r.status === 'AWAITING_PAYMENT').length,
      PAID: base.filter((r) => r.status === 'PAID').length,
      TRANSACTION_NOT_COMPLETED: base.filter((r) => r.status === 'TRANSACTION_NOT_COMPLETED').length,
      FLAGGED: base.filter((r) => r.status === 'FLAGGED').length,
    },
  }
}

export async function getWinnerPayment(auctionId: string): Promise<WinnerDetail> {
  await mockDelay()
  const r = rows.find((x) => x.auction_id === auctionId)
  if (!r) throw new ApiError(404, 'Không tìm thấy phiên')
  return structuredClone(r)
}
