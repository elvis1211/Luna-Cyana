import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { AnomalyPanel, AppraisalPanel } from '../../../components/staff/auction/AuctionOpsPanels'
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

/** Nút phụ trên thanh công cụ: cùng chiều cao 40px với nút chính và bộ chọn khoảng thời gian */
const toolButton =
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary'

const RANGES: { value: AuctionOpsRange; label: string }[] = [
  { value: 'TODAY', label: 'Hôm nay' },
  { value: 'LAST_7_DAYS', label: '7 ngày qua' },
]

/**
 * Dashboard của Staff nhóm AUCTION (số liệu theo khoảng Hôm nay / 7 ngày qua): tổng quan phiên & ký gửi, ký gửi cần định giá gấp,
 * cảnh báo bước giá. Danh sách phiên đang chạy nằm ở trang Giám sát phiên (có bộ lọc), không lặp lại ở đây.
 */
export function StaffAuctionDashboardPage() {
  const [range, setRange] = useState<AuctionOpsRange>('TODAY')
  const [data, setData] = useState<AuctionOpsDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Lần tải gần nhất đã xong — khác với yêu cầu hiện tại nghĩa là đang tải */
  const [doneKey, setDoneKey] = useState('')
  const [tick, setTick] = useState(0)
  /** undefined: đang tải · null: không tải được */
  const [sessionStats, setSessionStats] = useState<Pick<SessionListResponse, 'kpis' | 'month_label'> | null>()
  const [queueStats, setQueueStats] = useState<Pick<ConsignmentQueueResponse, 'summary' | 'next_up'> | null>()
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

  // F5 chỉ tải lại số liệu, không tải lại cả trang
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'F5' || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      reload()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reload])

  const loading = doneKey !== `${range}:${tick}`
  const kpis = data?.kpis

  return (
    <div className="flex flex-col gap-8">
      <StaffDashboardHeader
        title="Bảng điều khiển đấu giá"
        asideBesideFrom="xl"
        text="Tổng quan các phiên đấu giá trực tuyến, tiến độ ký gửi và chỉ số hiệu suất theo khoảng thời gian bạn chọn."
        meta={
          <>
            <span>
              <time className="luna-num text-luna-text">{clock.format(now)}</time> GMT+7
            </span>
          </>
        }
        aside={
          <div className="flex w-full flex-wrap items-center gap-2 xl:w-max xl:flex-nowrap">
            <div
              role="group"
              aria-label="Khoảng thời gian"
              className="flex h-10 w-full shrink-0 rounded-lg border border-white/5 bg-luna-surface p-1 sm:w-auto"
            >
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  aria-pressed={range === r.value}
                  onClick={() => setRange(r.value)}
                  className={`flex-1 whitespace-nowrap rounded-md px-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-luna-primary sm:flex-none ${
                    range === r.value ? 'bg-luna-card text-luna-text' : 'text-luna-muted hover:text-luna-text'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <span aria-hidden className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
            <button type="button" onClick={reload} aria-label="Tải lại số liệu" title="Tải lại (F5)" className={`${toolButton} w-10 px-0`}>
              <Icon name="sync" className={`text-xl! ${loading ? 'animate-spin' : ''}`} />
            </button>
            <Link
              to={STAFF_AUCTION_PATHS.monitor}
              aria-label={data ? `Giám sát phiên, ${data.live_sessions.length} phiên đang chạy` : 'Giám sát phiên'}
              className={toolButton}
            >
              <Icon name="monitor_heart" className="text-xl!" />
              <span className="hidden sm:inline">Giám sát phiên</span>
              {data && (
                <span className="luna-num rounded-full bg-luna-primary/15 px-2 text-xs leading-5 text-luna-primary">{data.live_sessions.length}</span>
              )}
            </Link>
            <Link
              to={STAFF_AUCTION_PATHS.schedule}
              className="nx-gold inline-flex h-10 flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary sm:flex-none"
            >
              <Icon name="add_circle" className="text-xl!" /> Tạo phiên mới
            </Link>
          </div>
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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {data?.urgent_appraisals === null ? (
          <p className={`${auctionCard} p-5 text-sm text-luna-body`}>Chưa có dữ liệu ký gửi cần thẩm định.</p>
        ) : (
          <AppraisalPanel items={data?.urgent_appraisals} total={data?.appraisal_total ?? 0} now={now} />
        )}
        {data?.unavailable_fields?.includes('anomaly') ? (
          <p className={`${auctionCard} p-5 text-sm text-luna-body`}>Chưa có dữ liệu giám sát bước giá bất thường.</p>
        ) : (
          <AnomalyPanel
            anomaly={data?.anomaly ?? null}
            others={data?.anomalies?.slice(1)}
            rule={data?.anomaly_rule}
            engine={data?.guard_engine}
          />
        )}
      </div>
    </div>
  )
}
