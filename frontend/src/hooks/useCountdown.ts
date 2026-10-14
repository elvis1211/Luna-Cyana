import { useEffect, useState } from 'react'

/** Đếm ngược tới thời điểm kết thúc (trả null nếu chưa có endTime). */
export function useCountdown(endTime?: string) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!endTime) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [endTime])
  if (!endTime) return null
  const total = Math.max(0, Math.floor((new Date(endTime).getTime() - now) / 1000))
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60, done: total === 0 }
}
