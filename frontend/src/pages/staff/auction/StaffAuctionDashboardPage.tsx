import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { AnomalyPanel, AppraisalPanel, LiveSessionRow } from '../../../components/staff/auction/AuctionOpsPanels'
import { auctionCard } from '../../../components/staff/auction/auctionOpsStyles'
import { useNow } from '../../../hooks/useNow'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import type { AuctionOpsDashboard, AuctionOpsRange, BidAnomaly } from '../../../types/staffAuction'
import { formatCount, formatDong, formatRate, pad2 } from '../../../utils/format'
import { STAFF_AUCTION_PATHS } from '../../../utils/staffPaths'

/** Tự làm mới số liệu mỗi 15 giây vì phiên đang chạy thay đổi liên tục */
const POLL_MS = 15_000
/** Số phiên hiện trên dashboard trước khi bấm "Xem toàn bộ" */
const PREVIEW_SIZE = 4

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

const RANGES: { value: AuctionOpsRange; label: string }[] = [
  { value: 'TODAY', label: 'Hôm nay' },
  { value: 'LAST_7_DAYS', label: '7 ngày qua' },
]

/** Dashboard ca trực của Staff nhóm AUCTION: phiên đang chạy, ký gửi cần định giá gấp, cảnh báo bước giá. */
export function StaffAuctionDashboardPage() {
  const [range, setRange] = useState<AuctionOpsRange>('TODAY')
  const [data, setData] = useState<AuctionOpsDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Lần tải gần nhất đã xong — khác với yêu cầu hiện tại nghĩa là đang tải */
  const [doneKey, setDoneKey] = useState('')
  const [tick, setTick] = useState(0)
  const [category, setCategory] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [monitor, setMonitor] = useState(false)
  const liveRef = useRef<HTMLElement>(null)
  const now = useNow()

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    const key = `${range}:${tick}`
    staffAuctionService
      .getAuctionOpsDashboard({ range })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setDoneKey(key))
    return () => {
      active = false
    }
  }, [range, tick])

  useEffect(() => {
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [reload])

  // F5 chỉ tải lại số liệu, không tải lại cả trang (giữ bộ lọc và trạng thái giám sát)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'F5' || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      reload()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reload])

  useEffect(() => {
    const sync = () => setMonitor(document.fullscreenElement === liveRef.current && liveRef.current != null)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  function toggleMonitor() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void liveRef.current?.requestFullscreen?.().catch(() => setMonitor((m) => !m))
  }

  const updateAnomaly = (next: BidAnomaly) => setData((d) => (d ? { ...d, anomaly: next } : d))

  const loading = doneKey !== `${range}:${tick}`
  const kpis = data?.kpis
  const sessions = [...(data?.live_sessions ?? [])]
    .filter((s) => !category || s.category === category)
    .sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at))
  const visible = showAll || monitor ? sessions : sessions.slice(0, PREVIEW_SIZE)
  const priorityCount = data?.live_sessions.some((s) => s.priority == null) ? '–' : data?.live_sessions.filter((s) => s.priority).length ?? 0
  const delta = kpis?.hammer_rate_delta

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold uppercase tracking-[0.16em]">
            <span className="text-luna-primary">Phòng điều hành trực tiếp</span>
            <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" />
            <span className="text-luna-muted">Ca trực đấu giá</span>
          </p>
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/5 bg-luna-surface px-3 text-sm">
              <span aria-hidden className="size-2 rounded-full bg-luna-primary shadow-[0_0_0_3px_rgb(116_220_229/0.18)]" />
              <time className="font-semibold tabular-nums text-luna-text">{clock.format(now)}</time>
              <span aria-hidden className="h-4 w-px bg-white/10" />
              <span className="text-luna-muted">GMT+7</span>
            </span>
            <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/5 bg-luna-surface px-3 text-sm font-semibold text-luna-text">
              <Icon name="sensors" className="text-lg text-luna-primary" /> Trực tiếp ({kpis?.live_sessions ?? '–'})
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Bảng điều khiển đấu giá</h1>
            <p className="mt-1 max-w-2xl text-base text-luna-body">
              Tổng quan các phiên đấu giá trực tuyến, tiến độ ký gửi và chỉ số hiệu suất trong ca trực.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Khoảng thời gian" className="inline-flex rounded-lg border border-white/5 bg-luna-surface p-1">
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  aria-pressed={range === r.value}
                  onClick={() => setRange(r.value)}
                  className={`min-h-9 rounded-md px-4 text-sm font-semibold transition ${
                    range === r.value ? 'bg-luna-card text-luna-text' : 'text-luna-muted hover:text-luna-text'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={reload}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
            >
              <Icon name="sync" className={`text-xl! ${loading ? 'animate-spin' : ''}`} /> Tải lại (F5)
            </button>
            <Link to={STAFF_AUCTION_PATHS.schedule} className="nx-gold inline-flex min-h-11 items-center gap-2 px-5 text-base!">
              <Icon name="add_circle" className="text-xl!" /> Tạo phiên đấu giá mới
            </Link>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu đấu giá. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Chỉ số ca trực" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          title="Phiên đang diễn ra"
          badge={
            <span className="inline-flex items-center gap-1.5 rounded-full bg-luna-primary/10 px-2 py-0.5 text-[0.6875rem] font-bold text-luna-primary">
              <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-luna-primary" /> LIVE
            </span>
          }
          highlight
          value={kpis && pad2(kpis.live_sessions)}
          unit="phiên điều phối"
          note={
            kpis && (
              <>
                <span className="flex items-center justify-between gap-2">
                  <span>
                    <b className="tabular-nums text-luna-text">{formatCount(kpis.live_bids)}</b> lượt đặt giá
                  </span>
                  <span className="font-semibold text-luna-primary">{kpis.live_activity == null ? 'Chưa có dữ liệu' : kpis.live_activity === 'ACTIVE' ? 'Tích cực' : 'Ổn định'}</span>
                </span>
                <span className="block">
                  Định giá mở: <b className="tabular-nums text-luna-text">{formatDong(kpis.live_opening_value)}</b>
                </span>
              </>
            )
          }
        />
        <Kpi
          title="Ký gửi chờ xét duyệt"
          icon="pending_actions"
          value={kpis?.pending_consignments == null ? undefined : pad2(kpis.pending_consignments)}
          unit="hiện vật lưu kho"
          note={
            kpis && (
              <span className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-luna-danger">
                  <Icon name="diamond" className="text-base" /> {kpis.vip_priority == null ? '–' : pad2(kpis.vip_priority)} hiện vật ưu tiên VIP
                </span>
                <span className="rounded-md bg-luna-card px-2 py-0.5 text-xs text-luna-body">{kpis.vip_tier ?? 'Chưa có dữ liệu'}</span>
              </span>
            )
          }
        />
        <Kpi
          title="Phiên sắp mở 24h"
          icon="event_upcoming"
          value={kpis && pad2(kpis.upcoming_24h)}
          unit="phiên chờ kích hoạt"
          note={
            kpis && (
              <span className="inline-flex items-center gap-1.5">
                <Icon name="lock" className="text-base text-luna-primary" /> {kpis.upcoming_note ?? 'Chưa có dữ liệu chuẩn bị phiên'}
              </span>
            )
          }
        />
        <Kpi
          title="Tỷ lệ gõ búa thành công"
          icon="gavel"
          value={kpis?.hammer_rate == null ? undefined : formatRate(kpis.hammer_rate)}
          accentValue
          unit={
            delta != null && (
              <span className={`inline-flex items-center text-sm font-bold ${delta >= 0 ? 'text-luna-primary' : 'text-luna-danger'}`}>
                <Icon name={delta >= 0 ? 'arrow_upward' : 'arrow_downward'} className="text-base" />
                {delta >= 0 ? '+' : '−'}
                {formatRate(Math.abs(delta))}
              </span>
            )
          }
          note={delta == null ? 'Chưa có dữ liệu so sánh' : range === 'TODAY' ? 'So sánh với cùng ngày tuần trước' : 'So sánh với 7 ngày trước đó'}
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section
          ref={liveRef}
          aria-label="Phiên đấu giá đang mở"
          className={`flex flex-col gap-4 ${monitor ? 'overflow-y-auto bg-luna-bg p-6' : ''}`}
        >
          <div className={`${auctionCard} flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between`}>
            <h2 className="flex items-center gap-3 text-xl font-bold text-luna-text">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-luna-primary shadow-[0_0_10px_rgb(116_220_229/0.7)]" />
              Phiên đấu giá đang mở cần giám sát
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="px-2 font-semibold tabular-nums text-luna-primary">
                {priorityCount}/{data?.live_total ?? 0} ưu tiên
              </span>
              <label className="relative inline-flex items-center">
                <span className="sr-only">Lọc theo danh mục</span>
                <Icon name="tune" className="pointer-events-none absolute left-3 text-lg text-luna-muted" />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-9 appearance-none rounded-lg border border-white/5 bg-luna-bg pl-9 pr-8 text-sm font-semibold text-luna-text focus:border-luna-primary/60 focus:outline-none"
                >
                  <option value="">Tất cả danh mục</option>
                  {data?.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <Icon name="expand_more" className="pointer-events-none absolute right-2 text-lg text-luna-muted" />
              </label>
              <button
                type="button"
                onClick={toggleMonitor}
                aria-pressed={monitor}
                className="inline-flex h-9 items-center gap-2 rounded-lg px-3 font-semibold text-luna-text transition hover:bg-white/5 hover:text-luna-primary"
              >
                <Icon name={monitor ? 'fullscreen_exit' : 'fullscreen'} className="text-lg" />
                {monitor ? 'Thoát Monitor' : 'Chế độ Monitor'}
              </button>
            </div>
          </div>

          {!data && !error && <SkeletonRows />}
          {data && visible.length === 0 && (
            <p className={`${auctionCard} p-6 text-center text-sm text-luna-muted`}>Không có phiên nào đang chạy trong danh mục này.</p>
          )}
          {visible.map((session) => (
            <LiveSessionRow key={session.auction_id} session={session} now={now} />
          ))}

          {data && (
            <div className={`${auctionCard} flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between`}>
              {data.anti_snipe && <p className="flex items-start gap-3 text-sm text-luna-body">
                <Icon name="terminal" className="mt-0.5 text-lg text-luna-primary" />
                Hệ thống tự động gia hạn {data.anti_snipe.extend_minutes} phút khi có lượt đặt giá ở {data.anti_snipe.window_seconds} giây cuối.
              </p>}
              {!monitor && sessions.length > PREVIEW_SIZE && (
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-luna-primary hover:text-luna-primary-soft"
                >
                  {showAll ? 'Thu gọn' : `Xem toàn bộ ${sessions.length} phiên đang chạy`}
                  <Icon name={showAll ? 'expand_less' : 'arrow_forward'} className="text-lg" />
                </button>
              )}
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-6">
          {data?.urgent_appraisals === null ? (
            <p className={`${auctionCard} p-5 text-sm text-luna-muted`}>Chưa có dữ liệu ký gửi cần thẩm định.</p>
          ) : <AppraisalPanel items={data?.urgent_appraisals} total={data?.appraisal_total ?? 0} now={now} />}
          {data?.unavailable_fields?.includes('anomaly') ? (
            <p className={`${auctionCard} p-5 text-sm text-luna-muted`}>Chưa có dữ liệu giám sát bước giá bất thường.</p>
          ) : <AnomalyPanel anomaly={data?.anomaly ?? null} engine={data?.guard_engine} onChange={updateAnomaly} />}
        </aside>
      </div>
    </div>
  )
}

function Kpi({
  title,
  icon,
  badge,
  value,
  unit,
  note,
  highlight = false,
  accentValue = false,
}: {
  title: string
  icon?: string
  badge?: ReactNode
  value: string | undefined
  unit: ReactNode
  note: ReactNode
  highlight?: boolean
  accentValue?: boolean
}) {
  return (
    <div className={`${auctionCard} relative flex flex-col overflow-hidden p-5`}>
      {highlight && <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-luna-primary shadow-[0_0_12px_rgb(116_220_229/0.7)]" />}
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-luna-body">{title}</p>
        {badge ?? (icon && <Icon name={icon} className="text-xl text-luna-primary" />)}
      </div>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={`text-4xl font-bold tabular-nums ${accentValue ? 'text-luna-primary' : 'text-luna-text'}`}>{value ?? '–'}</span>
        <span className="text-base text-luna-muted">{unit}</span>
      </p>
      <div className="mt-4 flex flex-col gap-1 text-sm leading-6 text-luna-muted">{note ?? ' '}</div>
    </div>
  )
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className={`${auctionCard} h-32 animate-pulse`} />
      ))}
    </>
  )
}
