// Class và hàm định dạng dùng chung cho các trang Buyer (tách khỏi BuyerUi.tsx để giữ fast refresh)

/** Nút chính / phụ dùng chung */
export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-full bg-luna-cyan px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-deep shadow-[0_0_16px_rgb(116_220_229/0.25)] transition-colors hover:bg-luna-cyan-hi disabled:cursor-not-allowed disabled:opacity-40'
export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-full border border-luna-line px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-mist transition-colors hover:border-luna-cyan/60 hover:text-luna-cyan disabled:cursor-not-allowed disabled:opacity-40'

/** Ô nhập / chọn dùng chung */
export const inputCls =
  'w-full rounded-luna-sm border border-luna-line bg-luna-deep/80 px-3.5 py-2.5 text-sm text-luna-ink outline-none transition placeholder:text-luna-mist/50 focus:border-luna-cyan focus:ring-2 focus:ring-luna-cyan/20 disabled:opacity-50 read-only:cursor-not-allowed read-only:text-luna-mist'
export const labelCls = 'mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-luna-mist'

/** "12:41 hôm nay" / "20:00 hôm qua" / "10/11/2026" theo giờ máy */
export function relativeDay(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return `${hm} hôm nay`
  if (d.toDateString() === yesterday.toDateString()) return `${hm} hôm qua`
  const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
  return withTime ? `${hm} ${date}` : date
}
