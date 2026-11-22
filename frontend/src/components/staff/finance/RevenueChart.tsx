import { useState } from 'react'
import type { RevenueDay } from '../../../types/finance'
import { formatCount, formatDong } from '../../../utils/format'

const GRID_LINES = 3
/** Số nhãn ngày tối đa dưới trục x — nhiều ngày thì giãn nhãn ra */
const MAX_X_LABELS = 10

/** Bước chia "đẹp" (1, 2, 2.5, 5 × 10^n) để nhãn trục y tròn số */
function niceStep(raw: number) {
  if (raw <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].find((m) => m * pow >= raw) ?? 10
  return step * pow
}

const dm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`
const dmy = (day: string) => `${dm(day)}/${day.slice(0, 4)}`

/** Biểu đồ cột doanh thu theo ngày: một chuỗi, một màu; rê chuột / focus vào cột để xem số liệu. */
export function RevenueChart({ days }: { days: RevenueDay[] }) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(...days.map((d) => d.total), 0)
  const step = niceStep(max / GRID_LINES)
  const top = step * GRID_LINES || 1
  const labelEvery = Math.ceil(days.length / MAX_X_LABELS)
  const peak = days.reduce((best, d) => (d.total > best.total ? d : best), days[0])
  const shown = active ?? null

  return (
    <figure className="m-0">
      <div
        role="img"
        aria-label={`Doanh thu ${days.length} ngày từ ${dmy(days[0].date)} đến ${dmy(days[days.length - 1].date)}; cao nhất ${formatDong(peak.total)} ngày ${dmy(peak.date)}. Số liệu chi tiết ở bảng bên dưới.`}
        className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3"
      >
        {/* Trục y */}
        <div aria-hidden className="relative h-56 w-24 sm:h-64 sm:w-28">
          {Array.from({ length: GRID_LINES + 1 }, (_, i) => (
            <span
              key={i}
              className="absolute right-0 -translate-y-1/2 font-mono text-[0.6875rem] tabular-nums text-luna-muted"
              style={{ top: `${100 - (i / GRID_LINES) * 100}%` }}
            >
              {formatCount(step * i)}đ
            </span>
          ))}
        </div>

        {/* Vùng vẽ */}
        <div className="relative h-56 sm:h-64" onMouseLeave={() => setActive(null)}>
          {Array.from({ length: GRID_LINES + 1 }, (_, i) => (
            <span
              key={i}
              aria-hidden
              className={`absolute inset-x-0 h-px ${i === 0 ? 'bg-white/15' : 'bg-white/5'}`}
              style={{ top: `${100 - (i / GRID_LINES) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex items-end gap-0.5 sm:gap-1">
            {days.map((d, i) => {
              const isActive = shown === i
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-label={`Ngày ${dmy(d.date)}: ${formatDong(d.total)}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  // Vùng bấm phủ cả cột chiều cao để dễ rê chuột vào cột thấp
                  className="group flex h-full min-w-0 flex-1 items-end justify-center focus:outline-none"
                >
                  <span
                    className={`block w-full max-w-7 rounded-t-[4px] transition-colors ${
                      isActive ? 'bg-luna-primary-soft shadow-[0_0_16px_rgb(116_220_229/0.45)]' : 'bg-luna-primary/60 group-hover:bg-luna-primary/80'
                    } group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-luna-primary`}
                    style={{ height: `${Math.max((d.total / top) * 100, d.total > 0 ? 1 : 0)}%` }}
                  />
                </button>
              )
            })}
          </div>
          {shown !== null && (
            <div
              role="status"
              className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-luna-card px-2.5 py-1.5 font-mono text-xs shadow-[0_8px_24px_rgb(1_10_17/0.6)]"
              style={{
                left: `clamp(7rem, ${((shown + 0.5) / days.length) * 100}%, calc(100% - 7rem))`,
                bottom: `calc(${(days[shown].total / top) * 100}% + 10px)`,
              }}
            >
              <span className="text-luna-muted">Ngày {dmy(days[shown].date)}: </span>
              <b className="text-luna-primary">{formatDong(days[shown].total)}</b>
            </div>
          )}
        </div>

        {/* Trục x */}
        <span aria-hidden />
        <div aria-hidden className="mt-3 flex gap-0.5 sm:gap-1">
          {days.map((d, i) => (
            <span
              key={d.date}
              className={`min-w-0 flex-1 overflow-visible whitespace-nowrap text-center font-mono text-[0.6875rem] ${shown === i ? 'text-luna-primary' : 'text-luna-muted'}`}
            >
              {/* Nhãn của cột đang chọn luôn hiện; nhãn thường sát bên thì ẩn để không chồng chữ */}
              {shown === i || (i % labelEvery === 0 && (shown === null || Math.abs(i - shown) > 1)) ? dm(d.date) : ''}
            </span>
          ))}
        </div>
      </div>
    </figure>
  )
}
