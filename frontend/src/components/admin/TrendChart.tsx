import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

export interface ChartSeries {
  name: string
  color: string
  values: number[]
}

interface TrendChartProps {
  title: string
  labels: string[]
  series: ChartSeries[]
  format: (value: number) => string
  /** Chữ gọn cho trục Y */
  formatAxis?: (value: number) => string
  height?: number
}

const PADDING = { top: 10, right: 12, bottom: 26, left: 62 }

function niceStep(max: number) {
  const rough = max / 4 || 1
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const scaled = rough / magnitude
  return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10) * magnitude
}

/** Biểu đồ đường SVG một trục: rê chuột hoặc phím mũi tên để đọc từng điểm, có bảng thay thế. */
export function TrendChart({ title, labels, series, format, formatAxis = format, height = 200 }: TrendChartProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  const clipId = useId()

  useEffect(() => {
    const element = containerRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const peak = Math.max(...series.flatMap((item) => item.values), 0)
  const step = niceStep(peak)
  const top = Math.ceil(peak / step) * step || 1
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step)
  const plotWidth = Math.max(1, width - PADDING.left - PADDING.right)
  const plotHeight = height - PADDING.top - PADDING.bottom
  const lastIndex = Math.max(1, labels.length - 1)
  const x = (index: number) => PADDING.left + (index / lastIndex) * plotWidth
  const y = (value: number) => PADDING.top + plotHeight - (value / top) * plotHeight
  const path = (values: number[]) => values.map((value, index) => `${index ? 'L' : 'M'}${x(index)} ${y(value)}`).join('')
  const labelEvery = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(plotWidth / 76))))

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left - PADDING.left) / plotWidth
    setActive(Math.min(labels.length - 1, Math.max(0, Math.round(ratio * lastIndex))))
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === 'Escape') return setActive(null)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const move = event.key === 'ArrowRight' ? 1 : -1
    setActive((index) => Math.min(labels.length - 1, Math.max(0, (index ?? labels.length) + move)))
  }

  const tooltipLeft = active === null ? 0 : x(active)
  const flip = tooltipLeft > width * 0.62

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-luna-body">
          {series.map((item) => (
            <li key={item.name} className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full" style={{ background: item.color }} />
              {item.name}
            </li>
          ))}
        </ul>
      )}
      <div ref={containerRef} className="relative" style={{ height }}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            tabIndex={0}
            aria-label={`${title}. Use the left and right arrow keys to read each point.`}
            className="block touch-pan-y"
            onPointerMove={onPointerMove}
            onPointerLeave={() => setActive(null)}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={PADDING.left} y={0} width={plotWidth} height={height} />
              </clipPath>
            </defs>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={PADDING.left} x2={width - PADDING.right} y1={y(tick)} y2={y(tick)} stroke="#1e3d52" strokeOpacity={0.55} />
                <text x={PADDING.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-luna-muted text-[11px] tabular-nums">
                  {formatAxis(tick)}
                </text>
              </g>
            ))}
            {labels.map((label, index) =>
              (labels.length - 1 - index) % labelEvery === 0 ? (
                <text key={`${label}-${index}`} x={x(index)} y={height - 6} textAnchor={index === labels.length - 1 ? 'end' : 'middle'} className="fill-luna-muted text-[11px]">
                  {label}
                </text>
              ) : null,
            )}
            <g clipPath={`url(#${clipId})`}>
              {series[0] && (
                <path
                  d={`${path(series[0].values)}L${x(labels.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`}
                  fill={series[0].color}
                  fillOpacity={0.1}
                />
              )}
              {[...series].reverse().map((item) => (
                <path key={item.name} d={path(item.values)} fill="none" stroke={item.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              ))}
            </g>
            {active !== null && (
              <g pointerEvents="none">
                <line x1={x(active)} x2={x(active)} y1={PADDING.top} y2={PADDING.top + plotHeight} stroke="#c5d4dd" strokeOpacity={0.45} />
                {series.map((item) => (
                  <circle key={item.name} cx={x(active)} cy={y(item.values[active])} r={4} fill={item.color} stroke="#0a2537" strokeWidth={2} />
                ))}
              </g>
            )}
          </svg>
        )}
        {active !== null && (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-40 rounded-sm border border-luna-primary-hover/40 bg-luna-bg px-3 py-2 text-xs shadow-lg shadow-black/50"
            style={flip ? { right: width - tooltipLeft + 10 } : { left: tooltipLeft + 10 }}
          >
            <p className="mb-1 text-luna-body">{labels[active]}</p>
            {series.map((item) => (
              <p key={item.name} className="flex items-center justify-between gap-4 whitespace-nowrap text-luna-text">
                <span className="flex items-center gap-1.5 text-luna-body">
                  <span className="size-2 rounded-full" style={{ background: item.color }} />
                  {item.name}
                </span>
                <span className="font-semibold tabular-nums">{format(item.values[active])}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-2 text-xs text-luna-muted">
        <summary className="w-fit cursor-pointer hover:text-luna-text">Xem dạng bảng</summary>
        <div className="mt-2 max-h-52 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <caption className="sr-only">{title}</caption>
            <thead className="sticky top-0 bg-luna-card text-luna-muted">
              <tr>
                <th scope="col" className="py-1 pr-3 font-normal">Ngày</th>
                {series.map((item) => <th key={item.name} scope="col" className="py-1 pr-3 text-right font-normal">{item.name}</th>)}
              </tr>
            </thead>
            <tbody className="text-luna-text">
              {labels.map((label, index) => (
                <tr key={`${label}-${index}`} className="border-t border-luna-line/50">
                  <th scope="row" className="py-1 pr-3 font-normal">{label}</th>
                  {series.map((item) => <td key={item.name} className="py-1 pr-3 text-right">{format(item.values[index])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
