import { formatRate } from '../../utils/format'

export interface Segment {
  name: string
  value: number
  color: string
  /** Chữ đậm hơn khi nền sáng */
  detail: string
}

/** Một tổng chia nhiều phần: phần đủ rộng mới in tỉ lệ, chú giải luôn có đủ tên và giá trị. */
export function SegmentedBar({ label, segments }: { label: string; segments: Segment[] }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0) || 1
  return (
    <div>
      <div
        role="img"
        aria-label={`${label}: ${segments.map((s) => `${s.name} ${formatRate(s.value / total, 0)}`).join(', ')}`}
        className="flex h-7 gap-0.5"
      >
        {segments.map((segment) => {
          const share = segment.value / total
          if (share === 0) return null
          return (
            <div
              key={segment.name}
              title={`${segment.name}: ${segment.detail}`}
              className="flex min-w-1 items-center overflow-hidden rounded-sm px-2 text-xs font-semibold text-black"
              style={{ width: `${share * 100}%`, background: segment.color }}
            >
              {share >= 0.12 && formatRate(share, 0)}
            </div>
          )
        })}
      </div>
      <ul className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        {segments.map((segment) => (
          <li key={segment.name} className="flex items-baseline justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5 text-stone-300">
              <span className="size-2 shrink-0 rounded-xs" style={{ background: segment.color }} />
              {segment.name}
            </span>
            <span className="whitespace-nowrap tabular-nums text-stone-100">{segment.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
