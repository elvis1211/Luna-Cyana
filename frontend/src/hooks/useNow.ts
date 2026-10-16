import { useEffect, useState } from 'react'

/** Thời điểm hiện tại, cập nhật mỗi `intervalMs` — dùng chung một bộ đếm cho cả lưới thẻ. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
