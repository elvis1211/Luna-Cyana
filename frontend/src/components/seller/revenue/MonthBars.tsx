import { useState } from 'react'
import { money } from '../../guest/lunaFormat'

/** Biểu đồ cột giá trị theo tháng (trang Doanh thu: đấu giá và Mua trên sàn) */
export function MonthBars({ data, unit, emptyText }: { data: { key: string; label: string; value: number; count: number }[]; unit: string; emptyText: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(...data.map((d) => d.value), 1)
  const empty = data.every((d) => d.value === 0)
  return (
    <div className="relative">
      {empty && <p className="absolute inset-0 z-10 grid place-items-center text-sm text-luna-body">{emptyText}</p>}
      <div className={`flex h-56 items-end gap-3 border-b border-luna-line pb-px sm:gap-5 ${empty ? 'opacity-30' : ''}`} role="list" aria-label="Giá trị theo tháng">
        {data.map((d, i) => {
          const h = d.value ? Math.max(4, (d.value / max) * 100) : 0
          return (
            <div
              key={d.key}
              role="listitem"
              aria-label={`${d.label}: ${money(d.value)}, ${d.count} ${unit}`}
              tabIndex={0}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="relative flex h-full flex-1 cursor-default items-end justify-center outline-none"
            >
              {hover === i && (
                <span className="absolute bottom-full z-20 mb-2 whitespace-nowrap rounded-luna-sm border border-luna-line bg-luna-card px-3 py-2 text-xs shadow-xl" style={{ bottom: `${h}%` }}>
                  <span className="block font-semibold text-luna-text">{d.label}</span>
                  <span className="luna-num block text-luna-primary">{money(d.value)}</span>
                  <span className="block text-luna-body">{d.count} {unit}</span>
                </span>
              )}
              <span className={`w-full max-w-12 rounded-t-[4px] transition-colors ${hover === i ? 'bg-luna-primary' : 'bg-luna-primary/70'}`} style={{ height: `${h}%` }} />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-3 sm:gap-5">
        {data.map((d) => <span key={d.key} className="flex-1 text-center text-[11px] text-luna-body">{d.label}</span>)}
      </div>
    </div>
  )
}
