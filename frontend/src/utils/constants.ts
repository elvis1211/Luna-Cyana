// Hằng số dùng chung toàn ứng dụng
export const BRAND = 'BLUEMOON'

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
