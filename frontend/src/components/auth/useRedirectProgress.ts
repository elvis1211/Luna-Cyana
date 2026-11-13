import { useEffect, useRef, useState } from 'react'

/** Đếm 0 → 100% trong `durationMs` rồi gọi `onDone` đúng một lần (màn "Đang chuyển…"). */
export function useRedirectProgress(onDone: () => void, durationMs = 2500) {
  const [pct, setPct] = useState(0)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  useEffect(() => {
    const start = performance.now()
    let fired = false
    const id = setInterval(() => {
      const p = Math.min(100, Math.round(((performance.now() - start) / durationMs) * 100))
      setPct(p)
      if (p >= 100 && !fired) {
        fired = true
        clearInterval(id)
        done.current()
      }
    }, 100)
    return () => clearInterval(id)
  }, [durationMs])

  return pct
}
