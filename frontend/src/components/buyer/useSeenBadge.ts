import { useEffect, useState } from 'react'

const read = (key: string): number | null => {
  try {
    const v = localStorage.getItem(key)
    return v != null && /^\d+$/.test(v) ? Number(v) : null
  } catch {
    return null
  }
}

/**
 * Badge "đã xem thì tắt": nhớ số lượng lúc người dùng mở trang (localStorage, riêng từng key / tài khoản).
 * Badge chỉ hiện khi số hiện tại lớn hơn số đã xem; số giảm (vd. đã thanh toán) thì hạ mốc đã xem theo,
 * để lần sau có mục mới vẫn báo lại.
 * @param key   khoá lưu (null khi chưa biết tài khoản)
 * @param count số hiện tại (null khi chưa tải)
 * @param viewing đang ở trang tương ứng → coi như đã xem hết
 * @returns số hiển thị trên badge, hoặc 0 nếu không cần hiện
 */
export function useSeenBadge(key: string | null, count: number | null, viewing: boolean): number {
  const [seen, setSeen] = useState<{ key: string; value: number } | null>(null)
  const stored = key ? (seen?.key === key ? seen.value : read(key)) : null

  // Điều chỉnh mốc ngay trong lúc render (có điều kiện dừng nên không lặp)
  if (key && count != null) {
    const target = viewing || (stored != null && count < stored) ? count : stored
    if (target != null && target !== stored) setSeen({ key, value: target })
  }

  useEffect(() => {
    if (!seen) return
    try { localStorage.setItem(seen.key, String(seen.value)) } catch { /* trình duyệt chặn lưu: badge chỉ tắt trong phiên này */ }
  }, [seen])

  if (count == null || count <= 0) return 0
  return count > (stored ?? 0) ? count : 0
}
