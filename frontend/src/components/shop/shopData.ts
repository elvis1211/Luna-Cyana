// Tiện ích dùng chung cho thẻ cửa hàng (trang chi tiết) và trang cửa hàng của người bán

/** Trang cửa hàng: Buyer xem trong khung Buyer, khách xem trang công khai */
export const shopPath = (sellerId: string, buyer: boolean) =>
  buyer ? `/buyer/cua-hang/${encodeURIComponent(sellerId)}` : `/nguoi-ban/${encodeURIComponent(sellerId)}`

/** "Nguyễn Văn An" -> "NA" cho ảnh đại diện chữ */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?'

/** Thời gian tham gia kiểu "3 năm", "5 tháng", "12 ngày" */
export function memberFor(iso: string, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000))
  if (days >= 365) return `${Math.floor(days / 365)} năm`
  if (days >= 30) return `${Math.floor(days / 30)} tháng`
  return days > 0 ? `${days} ngày` : 'Hôm nay'
}

/** 4.8 -> "4,8"; null -> "Chưa có" */
export const ratingText = (v: number | null | undefined) =>
  v == null ? 'Chưa có' : Number(v).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
