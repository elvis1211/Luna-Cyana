const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
export const formatVnd = (n: number) => vnd.format(n)
export const pad2 = (n: number) => String(n).padStart(2, '0')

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
