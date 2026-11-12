import { pad2 } from '../../utils/format'
import { useCountdown } from '../../hooks/useCountdown'

export function Remaining({ endTime }: { endTime: string }) {
  const c = useCountdown(endTime)
  if (!c) return null
  if (c.done) return <>Đã kết thúc</>
  return <>{pad2(c.h)}h {pad2(c.m)}m Remaining</>
}
