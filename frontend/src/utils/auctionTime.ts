// Helper định dạng thời gian / tiền rút gọn cho các trang quản lý auction của Seller
const DAY = 86_400_000

/** "Today" / "Tomorrow" / "In 9 days" */
export function daysUntilLabel(iso: string): string {
  const days = Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / DAY))
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return `In ${days} days`
}

/** "Nov 14 · 09:00" (theo múi giờ của trình duyệt) */
export function formatOpenDate(iso: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const hm = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${date} · ${hm}`
}

/** 3_200_000 -> "3.2M", 450_000 -> "450K" */
export function compactMoney(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return String(n)
}

/** Phần trăm thời gian đã trôi qua của auction (0–100) */
export function elapsedPercent(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime()
  const end = new Date(endIso).getTime()
  if (end <= start) return 100
  return Math.min(100, Math.max(0, Math.round(((Date.now() - start) / (end - start)) * 100)))
}
