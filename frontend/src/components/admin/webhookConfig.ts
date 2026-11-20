// Nhãn và màu của nhật ký webhook / IPN
import type { WebhookResult, WebhookSource } from '../../types/webhook'

export const SOURCE_META: Record<WebhookSource, { label: string; icon: string; chip: string }> = {
  VNPAY: { label: 'VNPAY IPN', icon: 'credit_card', chip: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary-soft' },
  GHN: { label: 'GHN Vận chuyển', icon: 'local_shipping', chip: 'border-luna-success/40 bg-luna-success/10 text-luna-success' },
}

export const RESULT_META: Record<WebhookResult, { label: string; short: string; pill: string; badge: string }> = {
  SUCCESS: { label: 'Thành công', short: 'OK', pill: 'border-luna-primary/40 bg-luna-primary/5 text-luna-primary', badge: 'bg-luna-primary/20 text-luna-primary' },
  DUPLICATE: { label: 'Trùng lặp', short: 'Idempotent', pill: 'border-white/10 bg-luna-card text-luna-text', badge: 'bg-white/10 text-luna-text' },
  FAILED: { label: 'Lỗi / cần phát lại', short: 'Lỗi xử lý', pill: 'border-luna-danger/50 bg-luna-danger-fill/70 text-luna-danger', badge: 'bg-luna-danger-fill text-luna-danger' },
  REJECTED: { label: 'Từ chối', short: 'Từ chối', pill: 'border-luna-danger/40 bg-luna-danger-fill/50 text-luna-danger', badge: 'bg-luna-danger-fill/70 text-luna-danger' },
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
