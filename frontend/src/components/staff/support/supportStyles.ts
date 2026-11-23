// Hằng số & tiện ích dùng chung cho khu Chăm sóc khách hàng (Staff nhóm SUPPORT)
import type { ComplaintStatus } from '../../../types/support'

/** Card lớn nền bg-mid, bo 16px */
export const supportCard = 'rounded-2xl border border-white/5 bg-luna-surface'

export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  NEW: 'Chờ tiếp nhận',
  AWAITING_RETURN: 'Chờ hàng về',
  REJECTED: 'Đã từ chối',
  REFUNDED: 'Đã hoàn tiền',
  CLOSED: 'Tự đóng (quá hạn gửi trả)',
}

/** 10 phút trước · 2 giờ trước · 3 ngày trước */
export function agoText(iso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ trước`
  return `${Math.floor(minutes / 1440)} ngày trước`
}
