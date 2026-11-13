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
  { code: 'SUPPORT', name: 'Support', description: 'Customer support, read-only access.' },
  { code: 'REVIEW', name: 'Review', description: 'Review products submitted by sellers.' },
  { code: 'AUCTION', name: 'Auction', description: 'Appraise consignments, set up and approve auctions.' },
  { code: 'OPERATIONS', name: 'Operations', description: 'Warehouse inbound and outbound.' },
  { code: 'FINANCE', name: 'Finance', description: 'Approve payouts and view revenue reports.' },
]
