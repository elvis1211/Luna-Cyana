import { useEffect, useMemo, useRef, useState } from 'react'
import { useNow } from '../../hooks/useNow'
import { formatUsd } from '../../utils/format'
import { Icon } from '../common/Icon'
import type { AuctionBid, AuctionBidsResponse } from '../../types/bid'

const H = 304
const M = { l: 64, r: 28, t: 30, b: 34 }
const TIMELINE_ROWS = 5

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const axisMoney = (n: number) => `${compact.format(n)} ₫`
const clock = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const dayClock = (iso: string) => `${new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} · ${clock(iso)}`

/** Vạch trục giá tròn số (1, 2, 5 x 10^n), khoảng 3-4 vạch */
function priceTicks(min: number, max: number) {
  const rough = (max - min) / 3
  const mag = 10 ** Math.floor(Math.log10(rough))
  const n = rough / mag
  const step = (n <= 1.5 ? 1 : n <= 3 ? 2 : n <= 7 ? 5 : 10) * mag
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v)
  return out
}

/**
 * Vị trí ngang 0..1 của từng bid. Khoảng nghỉ dài được nén theo căn bậc hai và mỗi bid có một khoảng tối thiểu,
 * nên bid dồn cục không thành vách đứng. Thứ tự và dữ liệu giữ nguyên; bid đều nhau thì vẫn cách đều.
 */
function timePositions(times: number[]) {
  if (times.length < 2) return [0.5]
  const gaps = times.slice(1).map((t, i) => Math.max(0, t - times[i]))
  const roots = gaps.map(Math.sqrt)
  const floor = (roots.reduce((a, b) => a + b, 0) / roots.length || 1) * 1.2
  const weights = roots.map((r) => r + floor)
  const total = weights.reduce((a, b) => a + b, 0)
  let run = 0
  return [0, ...weights.map((w) => (run += w) / total)]
}

/** Đường cong qua đúng từng điểm, không vọt quá giá thật vì tiếp tuyến tại mỗi điểm nằm ngang */
function curve(pts: { x: number; y: number }[]) {
  return pts
    .map((p, i) => {
      if (!i) return `M${p.x.toFixed(1)},${p.y.toFixed(1)}`
      const q = pts[i - 1]
      const mid = ((q.x + p.x) / 2).toFixed(1)
      return `C${mid},${q.y.toFixed(1)} ${mid},${p.y.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`
    })
    .join(' ')
}

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 60) return `${s} giây trước`
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`
  return `${Math.floor(s / 86400)} ngày trước`
}

const who = (b: AuctionBid) => (b.is_mine ? `${b.bidder_alias} (bạn)` : b.bidder_alias)

/**
 * Biểu đồ diễn biến giá: mỗi bid là một điểm (thời gian × giá), dữ liệu lấy từ GET /bids/?auction_id=.
 * Bid mới -> đoạn nối mới được vẽ ra và điểm mới tỏa vòng sáng. Kèm timeline các bid gần nhất.
 */
export function LotBidChart({
  bids,
  startingPrice,
  live,
}: {
  bids: AuctionBidsResponse | null
  startingPrice: number
  live: boolean
}) {
  const now = useNow(15_000)
  // Chuỗi bid theo thời gian tăng dần; bid đã huỷ không ảnh hưởng giá nên bỏ khỏi đường giá
  const series = useMemo(
    () =>
      (bids?.data ?? [])
        .filter((b) => b.status !== 'CANCELLED')
        .slice()
        .sort((a, b) => Date.parse(a.bid_time) - Date.parse(b.bid_time) || a.bid_amount - b.bid_amount),
    [bids],
  )
  const hasData = series.length > 0
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  const [hover, setHover] = useState<number | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const lastId = useRef<string | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasData])

  // Phát hiện bid mới (không tính lần tải đầu) để chạy hiệu ứng
  const topId = hasData ? series[series.length - 1].bid_id : null
  useEffect(() => {
    if (topId && lastId.current && lastId.current !== topId) {
      setFresh(topId)
      lastId.current = topId
      const t = setTimeout(() => setFresh(null), 2400)
      return () => clearTimeout(t)
    }
    lastId.current = topId
  }, [topId])

  const geo = useMemo(() => {
    if (!series.length) return null
    const times = series.map((b) => Date.parse(b.bid_time))
    const amounts = series.map((b) => b.bid_amount)
    const top = Math.max(...amounts)
    const lo = Math.min(startingPrice, ...amounts)
    // Đường giá chỉ chiếm khoảng 60% chiều cao, để không phóng đại mức tăng
    const range = Math.max(top - lo, top * 0.02, 1)
    const yMin = Math.max(0, lo - range * 0.3)
    const yMax = top + range * 0.4
    const iw = width - M.l - M.r
    const ih = H - M.t - M.b
    const pos = timePositions(times)
    const y = (v: number) => M.t + ih - ((v - yMin) / (yMax - yMin)) * ih
    const pts = series.map((b, i) => ({ b, x: M.l + 8 + pos[i] * (iw - 16), y: y(b.bid_amount) }))
    const ticks = priceTicks(yMin, yMax)
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((p, q) => p - q)
    const compressed = gaps.length > 1 && gaps[gaps.length - 1] > 4 * Math.max(gaps[Math.floor(gaps.length / 2)], 1000)
    return { pts, ticks, y, ih, compressed }
  }, [series, startingPrice, width])

  if (!bids || !geo) {
    return (
      <section aria-label="Lịch sử đặt giá" className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6">
        <h2 className="text-xl font-semibold text-luna-text">Lịch sử đặt giá</h2>
        <p className="mt-3 flex items-center gap-2 text-sm text-luna-body">
          <Icon name="gavel" className="text-lg! text-luna-primary" />
          {bids ? 'Chưa có lượt đặt giá nào.' : 'Chưa tải được lịch sử đặt giá.'}
        </p>
      </section>
    )
  }

  const { pts, ticks, y } = geo
  const last = pts[pts.length - 1]
  const peak = pts.reduce((m, p) => (p.b.bid_amount >= m.b.bid_amount ? p : m), pts[0])
  const leader = pts.find((p) => p.b.status === 'LEADING') ?? peak
  const line = curve(pts)
  const base = M.t + geo.ih
  const area = `${line} L${last.x.toFixed(1)},${base} L${pts[0].x.toFixed(1)},${base} Z`
  const prev = pts[pts.length - 2]
  const lastSeg = prev ? curve([prev, last]) : ''
  // Nhãn giữa trục: giờ thật của bid gần giữa nhất, bỏ qua nếu sẽ đè lên nhãn hai đầu
  const midPt = pts.reduce((m, p) => (Math.abs(p.x - width / 2) < Math.abs(m.x - width / 2) ? p : m), pts[0])
  const showMid = pts.length >= 3 && midPt.x - M.l > 140 && width - M.r - midPt.x > 80
  const sameDay = new Date(series[0].bid_time).toDateString() === new Date(last.b.bid_time).toDateString()
  const hp = hover !== null ? pts[hover] : null
  // Nhiều bid trên biểu đồ hẹp: thu nhỏ chấm để đường giá vẫn đọc được
  const dense = (width - M.l - M.r) / pts.length < 14
  const startY = y(startingPrice)
  const recent = series.slice(-TIMELINE_ROWS).reverse()
  const total = bids.total_bids

  const nearest = (clientX: number) => {
    const r = wrapRef.current?.getBoundingClientRect()
    if (!r) return
    const px = clientX - r.left
    let best = 0
    pts.forEach((p, i) => {
      if (Math.abs(p.x - px) < Math.abs(pts[best].x - px)) best = i
    })
    setHover(best)
  }

  return (
    <section aria-label="Lịch sử đặt giá" className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="text-xl font-semibold text-luna-text">Lịch sử đặt giá</h2>
          {(live || geo.compressed || total > series.length) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-luna-body">
              {total > series.length && <span>Hiển thị {series.length} / {total} lượt gần nhất</span>}
              {geo.compressed && <span>Rút gọn khoảng nghỉ dài, rê chuột để xem giờ chính xác</span>}
              {live && (
                <span className="inline-flex items-center gap-1 text-luna-primary">
                  <span className="size-1.5 animate-pulse rounded-full bg-luna-primary" /> đang cập nhật trực tiếp
                </span>
              )}
            </p>
          )}
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-xs text-luna-body">Người dẫn đầu</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-luna-text">
              <Icon name="military_tech" className="text-base! text-luna-primary" />
              {who(leader.b)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-luna-body">Giá cao nhất</dt>
            <dd key={peak.b.bid_id} className="nx-pop mt-0.5 font-medium luna-num text-luna-primary">
              {formatUsd(peak.b.bid_amount)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-luna-body">Tăng từ lúc mở</dt>
            <dd className="mt-0.5 font-medium luna-num text-luna-text">+{formatUsd(peak.b.bid_amount - startingPrice)}</dd>
          </div>
        </dl>
      </header>

      {/* Theo bề rộng của thẻ, không theo màn hình: thẻ hẹp thì xếp chồng để biểu đồ không bị bóp */}
      <div className="@container mt-5">
      <div className="grid grid-cols-1 gap-5 @min-[640px]:grid-cols-[minmax(0,1fr)_260px] @min-[640px]:gap-6">
        <div ref={wrapRef} className="relative min-w-0">
          <svg
            width={width}
            height={H}
            role="group"
            aria-label={`Diễn biến giá qua ${series.length} lượt, từ ${formatUsd(series[0].bid_amount)} lên ${formatUsd(peak.b.bid_amount)}`}
            className="block touch-pan-y overflow-visible"
            onPointerMove={(e) => nearest(e.clientX)}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id="nx-bid-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#74dce5" stopOpacity="0.28" />
                <stop offset="1" stopColor="#74dce5" stopOpacity="0" />
              </linearGradient>
            </defs>

            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.l} x2={width - M.r} y1={y(t)} y2={y(t)} stroke="#f4f7f8" strokeOpacity="0.08" />
                <text x={M.l - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8ea2af">
                  {axisMoney(t)}
                </text>
              </g>
            ))}
            <line x1={M.l} x2={width - M.r} y1={startY} y2={startY} stroke="#c5d4dd" strokeOpacity="0.45" strokeDasharray="4 5" />
            <text x={width - M.r} y={startY - 6} textAnchor="end" fontSize="10.5" fill="#c5d4dd">
              Khởi điểm {axisMoney(startingPrice)}
            </text>
            <text x={M.l} y={H - 8} fontSize="11" fill="#8ea2af">
              {dayClock(series[0].bid_time)}
            </text>
            {showMid && (
              <text x={midPt.x} y={H - 8} textAnchor="middle" fontSize="11" fill="#8ea2af">
                {clock(midPt.b.bid_time)}
              </text>
            )}
            {pts.length > 1 && (
              <text x={width - M.r} y={H - 8} textAnchor="end" fontSize="11" fill="#8ea2af">
                {sameDay ? clock(last.b.bid_time) : dayClock(last.b.bid_time)}
              </text>
            )}

            {pts.length > 1 && <path d={area} fill="url(#nx-bid-area)" />}
            {pts.length > 1 && (
              <path d={line} pathLength={1} className="nx-chart-draw" fill="none" stroke="#74dce5" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            )}
            {fresh && lastSeg && <path key={fresh} d={lastSeg} pathLength={1} className="nx-chart-new" fill="none" stroke="#a3e9ef" strokeWidth="4" strokeLinecap="round" />}

            {hp && <line x1={hp.x} x2={hp.x} y1={M.t} y2={base} stroke="#a3e9ef" strokeOpacity="0.35" />}

            {pts.map((p, i) => {
              const isPeak = p === peak
              return (
                <g key={p.b.bid_id}>
                  {fresh === p.b.bid_id && <circle key={fresh} cx={p.x} cy={p.y} r="6" className="nx-chart-ping" fill="none" stroke="#a3e9ef" strokeWidth="2" />}
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isPeak ? 6 : hover === i ? 5.5 : dense ? 2.25 : 4}
                    fill={isPeak ? '#a3e9ef' : p.b.is_mine ? '#5fd3a0' : '#0a2537'}
                    stroke={isPeak ? '#5fcbd6' : '#74dce5'}
                    strokeWidth={isPeak ? 2.5 : dense ? 1.25 : 2}
                    tabIndex={0}
                    role="img"
                    aria-label={`${who(p.b)} đặt ${formatUsd(p.b.bid_amount)} lúc ${dayClock(p.b.bid_time)}`}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    className="outline-none focus-visible:stroke-white"
                  />
                </g>
              )
            })}

            <text
              x={Math.min(Math.max(peak.x, M.l + 80), width - M.r - 80)}
              y={peak.y - 14}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="600"
              fill="#a3e9ef"
              paintOrder="stroke"
              stroke="#061b2a"
              strokeWidth="4"
              pointerEvents="none"
            >
              {peak.b.bidder_alias} · {axisMoney(peak.b.bid_amount)}
            </text>
          </svg>

          {hp && (
            <div
              role="status"
              className="pointer-events-none absolute z-10 w-[188px] rounded-lg border border-luna-primary/50 bg-luna-card p-3 text-xs shadow-[0_10px_24px_-8px_rgba(1,10,17,0.7)]"
              style={{ left: Math.min(Math.max(hp.x - 94, 0), width - 188), top: Math.max(hp.y - 104, 0) }}
            >
              <div className="font-medium text-luna-text">{who(hp.b)}</div>
              <div className="mt-1 text-base font-semibold luna-num text-luna-primary">{formatUsd(hp.b.bid_amount)}</div>
              <div className="mt-1 text-luna-body">{dayClock(hp.b.bid_time)}</div>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col @min-[640px]:border-l @min-[640px]:border-luna-line @min-[640px]:pl-6">
        <h3 className="pb-2 text-sm font-medium text-luna-text">Lượt đặt giá gần đây</h3>
        <ol aria-label="Lượt đặt giá gần đây" className={`grid flex-1 grid-cols-1 gap-x-6 @min-[420px]:grid-cols-2 @min-[640px]:grid-cols-1 ${recent.length >= 3 ? '@min-[640px]:auto-rows-fr' : '@min-[640px]:content-start'}`}>
          {recent.map((b, i) => {
            const idx = series.indexOf(b)
            const isLead = b.bid_id === leader.b.bid_id
            return (
              <li
                key={b.bid_id}
                onPointerEnter={() => setHover(idx)}
                onPointerLeave={() => setHover(null)}
                className={`flex items-center gap-2.5 border-t border-luna-line py-1.5 text-sm ${i === 0 && recent.length % 2 === 1 ? '@min-[420px]:col-span-2 @min-[640px]:col-span-1' : ''} ${b.bid_id === fresh ? 'nx-pop' : ''}`}
              >
                <span className={`mt-1.5 size-2 shrink-0 self-start rounded-full ${isLead ? 'bg-luna-primary' : hover === idx ? 'bg-luna-body' : 'bg-white/25'}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className={`wrap-anywhere ${b.is_mine ? 'text-luna-success' : 'text-luna-text'}`}>
                      {who(b)}
                      {b.is_auto_bid && <span className="ml-1.5 text-xs text-luna-body">Tự động</span>}
                    </span>
                    {/* Giờ chính xác nằm ở tooltip của biểu đồ khi rê vào dòng này */}
                    <time dateTime={b.bid_time} title={dayClock(b.bid_time)} className="text-xs whitespace-nowrap text-luna-body">
                      {ago(b.bid_time, now)}
                    </time>
                  </span>
                  <span className={`mt-0.5 block luna-num wrap-anywhere ${i === 0 ? 'font-semibold text-luna-primary' : 'text-luna-body'}`}>{formatUsd(b.bid_amount)}</span>
                </span>
              </li>
            )
          })}
        </ol>
        </div>
      </div>
      </div>
    </section>
  )
}
