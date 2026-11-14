// Hàm phụ dùng chung trong phòng đấu giá của buyer

/** Idempotency-Key mới cho mỗi thao tác tiền (giữ nguyên khi thử lại sau lỗi mạng) */
export const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`

/** "1.250.000" → 1250000; rỗng → null */
export const parseAmount = (text: string) => {
  const digits = text.replace(/\D/g, '')
  return digits ? Number(digits) : null
}

/** 1250000 → "1.250.000" (để hiển thị trong ô nhập) */
export const groupDigits = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** Đếm ngược còn lại tính bằng phút (để đổi màu "khẩn cấp") */
export const URGENT_MINUTES = 10
