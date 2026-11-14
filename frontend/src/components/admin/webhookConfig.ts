// Nhãn và màu của nhật ký webhook / IPN
import type { WebhookResult, WebhookSource } from '../../types/webhook'

export const SOURCE_META: Record<WebhookSource, { label: string; icon: string; chip: string }> = {
  VNPAY: { label: 'VNPAY IPN', icon: 'credit_card', chip: 'border-sky-400/40 bg-sky-400/10 text-sky-300' },
  GHN: { label: 'GHN Vận chuyển', icon: 'local_shipping', chip: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300' },
}

export const RESULT_META: Record<WebhookResult, { label: string; short: string; pill: string; badge: string }> = {
  SUCCESS: { label: 'Thành công', short: 'OK', pill: 'border-amber-300/40 bg-amber-300/5 text-amber-300', badge: 'bg-amber-300/20 text-amber-300' },
  DUPLICATE: { label: 'Trùng lặp', short: 'Idempotent', pill: 'border-white/10 bg-[#0a2537] text-stone-200', badge: 'bg-white/10 text-stone-200' },
  FAILED: { label: 'Lỗi / cần phát lại', short: 'Lỗi xử lý', pill: 'border-red-400/50 bg-red-900/70 text-red-300', badge: 'bg-red-900 text-red-200' },
  REJECTED: { label: 'Từ chối', short: 'Từ chối', pill: 'border-red-400/40 bg-red-900/50 text-red-300', badge: 'bg-red-900/70 text-red-200' },
}

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })

/** "14:28:05" hoặc "14:28:05 16/04/2026" */
export const formatClock = (iso: string, withDate = false) => {
  const d = new Date(iso)
  return withDate ? `${clock.format(d)} ${date.format(d)}` : clock.format(d)
}
export const formatDate = (iso: string) => date.format(new Date(iso))

/** yyyy-mm-dd của hôm nay theo giờ Việt Nam */
export const todayVn = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
