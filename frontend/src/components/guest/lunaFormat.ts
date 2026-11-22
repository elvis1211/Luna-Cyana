import { formatVnd, pad2 } from '../../utils/format'
import type { LotCondition } from '../../types/liveAuction'

export const CONDITION_LABEL: Record<LotCondition, string> = {
  EXCELLENT: 'Xuất sắc',
  VERY_GOOD: 'Rất tốt',
  GOOD: 'Tốt',
}
export const conditionText = (c: string | null | undefined) =>
  c ? (CONDITION_LABEL as Record<string, string>)[c] ?? c : '—'

/**
 * Tiền cọc dự kiến — cùng công thức backend (common/util/DepositAmounts.java):
 * 10% giá khởi điểm, làm tròn LÊN bội số 10.000 ₫, tối thiểu 10.000 ₫, không vượt giá khởi điểm.
 * Số chính xác của từng người vẫn do API /deposits/requirement trả về sau khi đăng nhập.
 */
export function depositFor(startPrice: number): number {
  const byRate = Math.ceil((startPrice * 0.1) / 10_000) * 10_000
  return Math.min(Math.max(byRate, 10_000), startPrice)
}

/** Bước giá dưới dạng % giá khởi điểm, ví dụ "5%" */
export const incrementPercent = (increment: number, start: number) =>
  start > 0 ? `${Math.round((increment / start) * 100)}%` : ''

/** Đường dẫn trang chi tiết công khai của khách */
export const auctionHref = (auctionId: string) => `/dau-gia/${encodeURIComponent(auctionId)}`
export const productHref = (productId: string) => `/mua-tren-san/${encodeURIComponent(productId)}`

/** Tiền hiển thị trên trang khách (VND, khớp đơn vị backend trả về). */
export const money = (n: number | null | undefined) => (n == null ? '--' : formatVnd(n))

/** "Còn 2 ngày 14 giờ" / "Còn 18 giờ 20 phút" / "Còn 4 phút" / "Đã kết thúc" */
export function timeLeftText(endIso: string, now: number): string {
  const ms = new Date(endIso).getTime() - now
  if (Number.isNaN(ms)) return '—'
  if (ms <= 0) return 'Đã kết thúc'
  const totalMin = Math.floor(ms / 60000)
  const d = Math.floor(totalMin / 1440)
  const h = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  if (d > 0) return `Còn ${d} ngày ${pad2(h)} giờ`
  if (h > 0) return `Còn ${h} giờ ${pad2(m)} phút`
  return `Còn ${Math.max(1, m)} phút`
}

/** "20:00 ngày 18/04" theo giờ máy người xem */
export function startText(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())} ngày ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`
}

/** Tách giờ/phút/giây còn lại để vẽ đồng hồ đếm ngược */
export function hmsLeft(endIso: string, now: number) {
  const total = Math.max(0, Math.floor((new Date(endIso).getTime() - now) / 1000))
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60, done: total === 0 }
}

/** Mã lot hiển thị: lot_number nếu có, không thì rút gọn auction_id */
export const lotCode = (lot: { lot_number?: string | null; auction_id: string }) =>
  lot.lot_number ? `#${lot.lot_number.replace(/^#/, '')}` : `#${lot.auction_id}`
