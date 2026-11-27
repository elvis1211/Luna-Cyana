import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { AnomalyPanel, AppraisalPanel, LiveSessionTable } from '../../../components/staff/auction/AuctionOpsPanels'
import { auctionCard } from '../../../components/staff/auction/auctionOpsStyles'
import { StaffDashboardHeader } from '../../../components/staff/common/StaffDashboardUi'
import { AuctionOverviewPanel } from '../../../components/staff/auction/AuctionOverviewPanel'
import { useNow } from '../../../hooks/useNow'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import type { AuctionOpsDashboard, AuctionOpsRange, ConsignmentQueueResponse, SessionListResponse } from '../../../types/staffAuction'
import { STAFF_AUCTION_PATHS } from '../../../utils/staffPaths'

/** Tự làm mới số liệu mỗi 15 giây vì phiên đang chạy thay đổi liên tục */
const POLL_MS = 15_000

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
  const [monitor, setMonitor] = useState(false)
  /** undefined: đang tải · null: không tải được */
  const [sessionStats, setSessionStats] = useState<Pick<SessionListResponse, 'kpis' | 'month_label'> | null>()
  const [queueStats, setQueueStats] = useState<Pick<ConsignmentQueueResponse, 'summary' | 'next_up'> | null>()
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
    let active = true
    void Promise.allSettled([
      staffAuctionService.listSessions({ tab: 'ALL', sort: 'RECENT', page: 1, size: 1 }),
      staffAuctionService.listConsignmentQueue({ tab: 'ALL', sort: 'PRIORITY', page: 1, size: 1 }),
    ]).then(([list, queue]) => {
      if (!active) return
      setSessionStats(list.status === 'fulfilled' ? list.value : null)
      setQueueStats(queue.status === 'fulfilled' ? queue.value : null)
    })
    return () => {
      active = false
    }
  }, [tick])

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


  const loading = doneKey !== `${range}:${tick}`
  const kpis = data?.kpis
  const sessions = [...(data?.live_sessions ?? [])]
    .filter((s) => !category || s.category === category)
    .sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at))
  const priorityCount = data?.live_sessions.some((s) => s.priority == null) ? '–' : data?.live_sessions.filter((s) => s.priority).length ?? 0

  return (
    <div className="flex flex-col gap-8">
      <StaffDashboardHeader
        title="Bảng điều khiển đấu giá"
        text="Tổng quan các phiên đấu giá trực tuyến, tiến độ ký gửi và chỉ số hiệu suất trong ca trực."
        meta={
          <>
            <span>
              <time className="luna-num text-luna-text">{clock.format(now)}</time> GMT+7
            </span>
          </>
        }
        aside={
          <>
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
          </>
        }
      />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu đấu giá. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <AuctionOverviewPanel kpis={kpis} sessions={sessionStats} queue={queueStats} rangeLabel={range === 'TODAY' ? 'hôm nay' : '7 ngày qua'} />

      {/* Giám sát phiên: khối chính của dashboard, liệt kê đủ mọi phiên đang chạy */}
      <section
        ref={liveRef}
        aria-labelledby="monitor-title"
        className={`${auctionCard} overflow-hidden ${monitor ? 'overflow-y-auto rounded-none border-0 bg-luna-bg p-6' : ''}`}
      >
        <div className="flex flex-col gap-3 border-b border-luna-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 id="monitor-title" className="flex items-center gap-2 text-xl font-semibold text-luna-text">
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-luna-primary motion-safe:animate-pulse" />
              Giám sát phiên
            </h2>
            <p className="mt-1 text-sm text-luna-body">
              <span className="luna-num font-semibold text-luna-text">{data ? sessions.length : '–'}</span> phiên đang chạy
              {category && ` trong ${category}`}
              {typeof priorityCount === 'number' && priorityCount > 0 && (
                <>
                  {' '}
                  · <span className="luna-num font-semibold text-luna-primary">{priorityCount}</span> cần ưu tiên
                </>
              )}
              {' '}· xếp theo giờ kết thúc gần nhất
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex items-center">
              <span className="sr-only">Lọc theo danh mục</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 appearance-none rounded-md border border-luna-line bg-luna-bg pl-3 pr-8 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none"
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
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-luna-line px-3 text-sm text-luna-text transition-colors hover:border-luna-primary/40 hover:text-luna-primary"
            >
              <Icon name={monitor ? 'fullscreen_exit' : 'fullscreen'} className="text-lg" />
              {monitor ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            </button>
            <Link
              to={STAFF_AUCTION_PATHS.monitor}
              className="inline-flex h-9 items-center gap-1 px-2 text-sm font-semibold text-luna-primary hover:underline"
            >
              Trang giám sát <Icon name="arrow_forward" className="text-base" />
            </Link>
          </div>
        </div>

        {!data && !error ? (
          <div className="flex flex-col gap-px">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-16 animate-pulse bg-white/[0.02]" />
            ))}
          </div>
        ) : (
          data && <LiveSessionTable sessions={sessions} now={now} emptyText={category ? `Không có phiên nào đang chạy trong ${category}.` : undefined} />
        )}

        {data?.anti_snipe && (
          <p className="flex items-start gap-2 border-t border-luna-line px-5 py-3 text-xs text-luna-body">
            <Icon name="info" className="mt-px text-base text-luna-muted" />
            Hệ thống tự gia hạn <span className="luna-num font-semibold text-luna-text">{data.anti_snipe.extend_minutes}</span> phút khi có lượt đặt giá trong{' '}
            <span className="luna-num font-semibold text-luna-text">{Math.round(data.anti_snipe.window_seconds / 60)}</span> phút cuối, không giới hạn số lần.
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {data?.urgent_appraisals === null ? (
          <p className={`${auctionCard} p-5 text-sm text-luna-body`}>Chưa có dữ liệu ký gửi cần thẩm định.</p>
        ) : (
          <AppraisalPanel items={data?.urgent_appraisals} total={data?.appraisal_total ?? 0} now={now} />
        )}
        {data?.unavailable_fields?.includes('anomaly') ? (
          <p className={`${auctionCard} p-5 text-sm text-luna-body`}>Chưa có dữ liệu giám sát bước giá bất thường.</p>
        ) : (
          <AnomalyPanel anomaly={data?.anomaly ?? null} engine={data?.guard_engine} />
        )}
      </div>
    </div>
  )
}
