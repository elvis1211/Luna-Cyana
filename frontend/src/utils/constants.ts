// Hằng số dùng chung toàn ứng dụng
import type { StaffGroupCode } from '../types/user'

export const BRAND = 'LUNA CYANA'

/**
 * Bật/tắt tính năng theo quyết định BA 09/11/2026.
 * Giỏ hàng tạm ngưng trong MVP: giữ code nhưng ẩn khỏi giao diện (người thắng thanh toán tại /auction/:id/pay).
 */
export const FEATURES = {
  cart: false,
} as const

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const PHONE_RE = /^(0|\+84)\d{9}$/
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/
export const OTP_COOLDOWN_SECONDS = 60

// Nhóm Staff khớp identity.staff_group (Flyway V23); Admin chọn ít nhất 1 nhóm khi tạo Staff
export const STAFF_GROUP_OPTIONS: ReadonlyArray<{ code: StaffGroupCode; name: string; description: string }> = [
  { code: 'SUPPORT', name: 'Chăm sóc khách hàng', description: 'Tiếp nhận và xử lý khiếu nại, yêu cầu trả hàng.' },
  { code: 'REVIEW', name: 'Kiểm duyệt', description: 'Kiểm duyệt sản phẩm người bán gửi lên.' },
  { code: 'AUCTION', name: 'Đấu giá', description: 'Thẩm định ký gửi, thiết lập và lên lịch phiên đấu giá.' },
  { code: 'OPERATIONS', name: 'Kho & vận hành', description: 'Nhập kho, xuất kho và bàn giao vận chuyển.' },
  { code: 'FINANCE', name: 'Tài chính', description: 'Duyệt giải ngân, đối soát và xem báo cáo doanh thu.' },
]
