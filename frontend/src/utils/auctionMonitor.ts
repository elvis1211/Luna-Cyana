import type { MonitorStatus } from '../types/staffAuction'
import { formatDong } from './format'

/** Only server-confirmed states can announce a closed auction. */
export function monitorAnnouncement(status: MonitorStatus, price: number, bidder: string | null, increment: number) {
  if (status === 'CANCELLED') return 'Phiên đã hủy.'
  if (status === 'UNSOLD') return 'Phiên đã kết thúc, không có người thắng.'
  if (status === 'ENDED') return 'Phiên đã kết thúc. Xem kết quả được hệ thống ghi nhận trong hồ sơ phiên.'
  if (status === 'SCHEDULED') return 'Phiên chưa mở nhận giá.'
  if (status === 'PAUSED') return 'Phiên đang tạm dừng, không nhận lượt đặt giá mới.'
  return bidder
    ? `#${bidder} đang dẫn đầu với ${formatDong(price)}. Giá hợp lệ kế tiếp: ${formatDong(price + increment)}.`
    : 'Chưa có lượt đặt giá.'
}
