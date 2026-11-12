import { useCountdown } from '../../hooks/useCountdown'
import { pad2 } from '../../utils/format'

/** Đồng hồ lease: chỉ hiển thị khi task đã được claim (BR-TASK-02). */
export function LeaseTimer({ expiresAt, compact = false }: { expiresAt: string; compact?: boolean }) {
  const left = useCountdown(expiresAt)
  if (!left) return null
  const text = `${pad2(left.h)}:${pad2(left.m)}:${pad2(left.s)}`
  const expired = left.done
  return (
    <span
      role="timer"
      aria-label={expired ? 'Quyền xử lý đã hết hạn' : `Quyền xử lý còn ${text}`}
      className={`inline-flex items-center gap-2 rounded-full border font-bold tabular-nums ${
        compact ? 'min-h-7 px-2.5 text-[0.6875rem]' : 'min-h-9 px-3.5 text-xs'
      } ${expired ? 'border-red-400/60 bg-red-900 text-red-400' : 'border-amber-300/40 bg-amber-300/[0.07] text-amber-300'}`}
    >
      <span className={`size-1.5 rounded-full ${expired ? 'bg-red-400' : 'nx-lantern-glow bg-amber-300'}`} />
      {text}
    </span>
  )
}
