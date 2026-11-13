// Tiện ích dùng chung cho khu Tài chính (Staff nhóm FINANCE)
import type { PayoutItem } from '../types/finance'

/** Khoản còn thao tác được (đề xuất / duyệt / giải ngân) */
export const isPayoutActionable = (item: PayoutItem) => item.status === 'PENDING_APPROVAL' || item.status === 'ELIGIBLE'

const vnDateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour12: false,
})
/** "11:30 11/05/2026" theo giờ Việt Nam */
export const formatVnDateTime = (iso: string) => vnDateTime.format(new Date(iso)).replace(',', '')
