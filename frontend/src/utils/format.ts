const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
export const formatVnd = (n: number) => vnd.format(n)
export const pad2 = (n: number) => String(n).padStart(2, '0')

const decimal = (digits: number) =>
  new Intl.NumberFormat('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

/** "18,42 tỷ ₫", "214 tr ₫": số tiền lớn dạng gọn cho dashboard */
export const formatVndCompact = (n: number) => {
  const size = Math.abs(n)
  if (size >= 1e9) return `${decimal(2).format(n / 1e9)} tỷ ₫`
  if (size >= 1e6) return `${decimal(0).format(n / 1e6)} tr ₫`
  return formatVnd(Math.round(n))
}

/** 0.069 → "6,9%" */
export const formatRate = (rate: number, digits = 1) => `${decimal(digits).format(rate * 100)}%`
export const formatCount = (n: number) => decimal(0).format(n)

const usd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
export const formatUsd = (n: number) => usd.format(n)
export const formatShortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** "Oct 08, 2026" */
export const formatAddedDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })

const usd2 = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
/** "420.000 ₫" */
export const formatUsd2 = (n: number) => usd2.format(n)

/** "October 24, 2026 • 14:32 GMT+7" — theo múi giờ của máy người dùng; "—" nếu ngày không hợp lệ */
/** Giờ gửi duyệt luôn theo giờ Việt Nam (GMT+7), không phụ thuộc múi giờ trình duyệt. */
const reviewTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
export const formatReviewTime = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : `${reviewTime.format(d)} (GMT+7)`
}

export const formatDateTime = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const date = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short' })
  return `${date} • ${time}`
}

const dong = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
/** "4.250.000đ" — kiểu viết tiền của giao diện Luna Cyana */
export const formatDong = (n: number) => `${dong.format(n)}đ`

const viDateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour12: false,
})
/** "14:30 15/11/2026" theo giờ Việt Nam; "—" nếu ngày không hợp lệ */
export const formatViDateTime = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : viDateTime.format(d)
}
