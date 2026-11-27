import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { FinanceFooter, Money } from '../../../components/staff/finance/FinancePanels'
import { RevenueChart } from '../../../components/staff/finance/RevenueChart'
import { financeCard } from '../../../components/staff/finance/financeStyles'
import { getErrorMessage } from '../../../services/apiError'
import { financeService } from '../../../services/financeService'
import { useAuth } from '../../../state/authStore'
import type { RevenueDay, RevenueMetric, RevenueReport } from '../../../types/finance'
import { formatRate } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'

type RangeKey = '7d' | '30d' | 'month' | 'custom'

const RANGES: { value: RangeKey; label: string }[] = [
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: 'month', label: 'Tháng này' },
  { value: 'custom', label: 'Tùy chọn' },
]

const DAY_MS = 86_400_000
/** yyyy-mm-dd theo giờ Việt Nam */
const vnDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(ms))
const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)
const dmy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`

function resolveRange(key: RangeKey, from: string | null, to: string | null, now: number) {
  const today = vnDay(now)
  if (key === '7d') return { from: vnDay(now - 6 * DAY_MS), to: today }
  if (key === 'month') return { from: `${today.slice(0, 8)}01`, to: today }
  if (key === 'custom' && isDay(from) && isDay(to) && from <= to) return { from, to }
  return { from: vnDay(now - 29 * DAY_MS), to: today }
}

/** Tải bảng chi tiết dạng CSV (có BOM để Excel đọc đúng tiếng Việt) */
function exportCsv(report: RevenueReport) {
  const rows = [
    ['Ngày', 'Phí bán trực tiếp', 'Hoa hồng đấu giá', 'Phí ký gửi', 'Tổng'],
    ...report.daily.map((d) => [dmy(d.date), d.direct_fee, d.auction_commission, d.consignment_fee, d.total]),
    ['Tổng cộng', report.direct_fee.value, report.auction_commission.value, report.consignment_fee.value, report.total.value],
  ]
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `bao-cao-doanh-thu_${report.from}_${report.to}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/** Màn Báo cáo doanh thu (REPORT.REVENUE.VIEW): KPI theo nguồn, biểu đồ và bảng chi tiết theo ngày. */
export function StaffFinanceReportsPage() {
  const { user } = useAuth()
  if (!hasPermission(user, 'REPORT.REVENUE.VIEW')) return <RestrictedReport />
  return <RevenueReportView />
}

function RevenueReportView() {
  const [params, setParams] = useSearchParams()
  const rawRange = params.get('range')
  const rangeKey: RangeKey = RANGES.some((r) => r.value === rawRange) ? (rawRange as RangeKey) : '30d'
  /** Mốc "hôm nay" cố định trong phiên xem trang để các khoảng 7/30 ngày không nhảy khi render lại */
  const [now] = useState(() => Date.now())
  const { from, to } = resolveRange(rangeKey, params.get('from'), params.get('to'), now)
  const today = vnDay(now)

  const [report, setReport] = useState<RevenueReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [doneKey, setDoneKey] = useState('')
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])
  const requestKey = `${from}|${to}|${tick}`

  useEffect(() => {
    let active = true
    financeService
      .getRevenueReport({ from, to })
      .then((next) => {
        if (!active) return
        setReport(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setDoneKey(requestKey))
    return () => {
      active = false
    }
  }, [from, to, requestKey])

  const setRange = (key: RangeKey) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (key === '30d') next.delete('range')
        else next.set('range', key)
        if (key === 'custom') {
          next.set('from', from)
          next.set('to', to)
        } else {
          next.delete('from')
          next.delete('to')
        }
        return next
      },
      { replace: true },
    )
  const setCustom = (changes: { from?: string; to?: string }) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('range', 'custom')
        next.set('from', changes.from ?? from)
        next.set('to', changes.to ?? to)
        return next
      },
      { replace: true },
    )

  const loading = doneKey !== requestKey
  const empty = report && report.daily.length === 0
  const newestFirst = report ? [...report.daily].reverse() : []

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Báo cáo doanh thu</h1>
            <p className="mt-2 text-sm text-luna-body">
              Kỳ báo cáo <span className="luna-num font-semibold text-luna-text">{dmy(from)} – {dmy(to)}</span>
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-luna-muted">
              <Icon name="lock" className="text-sm!" /> Chỉ nhân viên Tài chính được ủy quyền và Quản trị viên xem được báo cáo này.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Khoảng thời gian" className="inline-flex rounded-lg border border-white/5 bg-luna-surface p-1">
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  aria-pressed={rangeKey === r.value}
                  onClick={() => setRange(r.value)}
                  className={`min-h-9 whitespace-nowrap rounded-md px-3 text-sm transition ${
                    rangeKey === r.value ? 'bg-luna-card font-semibold text-luna-primary' : 'text-luna-body hover:text-luna-text'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!report || !!empty || loading}
              onClick={() => report && exportCsv(report)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icon name="download" className="text-lg" /> Xuất báo cáo
            </button>
          </div>
        </header>
        {rangeKey === 'custom' && (
          <fieldset className="flex flex-wrap items-center gap-3 self-start rounded-lg border border-white/5 bg-luna-surface px-3 py-2 text-sm text-luna-text lg:self-end">
            <legend className="sr-only">Khoảng thời gian tùy chọn</legend>
            <label className="flex items-center gap-2">
              <span className="text-luna-muted">Từ</span>
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => e.target.value && setCustom({ from: e.target.value })}
                className="bg-transparent luna-num [color-scheme:dark] focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-luna-muted">đến</span>
              <input
                type="date"
                value={to}
                min={from}
                max={today}
                onChange={(e) => e.target.value && setCustom({ to: e.target.value })}
                className="bg-transparent luna-num [color-scheme:dark] focus:outline-none"
              />
            </label>
          </fieldset>
        )}
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được báo cáo. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Tổng quan doanh thu" className={`grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4 ${loading && report ? 'opacity-60' : ''}`}>
        <RevenueKpi title="Tổng doanh thu" metric={report?.total} accent />
        <RevenueKpi title="Phí bán trực tiếp" metric={report?.direct_fee} />
        <RevenueKpi title="Hoa hồng đấu giá" metric={report?.auction_commission} />
        <RevenueKpi title="Phí ký gửi" metric={report?.consignment_fee} />
      </section>

      {empty ? (
        <section className={`${financeCard} flex flex-col items-center gap-3 px-6 py-14 text-center`}>
          <Icon name="inbox" className="text-4xl! text-luna-muted" />
          <h2 className="text-xl font-semibold text-luna-text">Chưa có bản ghi</h2>
          <p className="max-w-md text-sm leading-6 text-luna-body">
            Không có dữ liệu trong khoảng thời gian được chọn. Vui lòng chọn lại khoảng thời gian khác.
          </p>
          <button
            type="button"
            onClick={() => setRange('30d')}
            className="mt-1 min-h-10 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
          >
            Chọn lại thời gian
          </button>
        </section>
      ) : (
        <>
          <section aria-labelledby="chart-title" className={`${financeCard} p-6 sm:p-8 ${loading && report ? 'opacity-60' : ''}`}>
            <h2 id="chart-title" className="mb-6 text-xl font-semibold text-luna-text">
              Biểu đồ doanh thu theo ngày
            </h2>
            {report ? <RevenueChart days={report.daily} /> : <div className="h-64 animate-pulse rounded-lg bg-white/[0.03]" />}
          </section>

          <section aria-labelledby="table-title" className={`${financeCard} p-6 sm:p-8 ${loading && report ? 'opacity-60' : ''}`}>
            <h2 id="table-title" className="mb-6 text-xl font-semibold text-luna-text">
              Bảng chi tiết theo ngày
            </h2>
            {!report ? (
              <div className="h-64 animate-pulse rounded-lg bg-white/[0.03]" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-right">
                  <thead>
                    <tr className="bg-luna-card/60 text-xs font-medium uppercase tracking-wider text-luna-body">
                      <th scope="col" className="rounded-l-lg px-5 py-3 text-left font-semibold">Ngày</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Phí bán trực tiếp</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Hoa hồng đấu giá</th>
                      <th scope="col" className="px-5 py-3 font-semibold">Phí ký gửi</th>
                      <th scope="col" className="rounded-r-lg px-5 py-3 font-semibold">Tổng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {newestFirst.map((d) => (
                      <DayRow key={d.date} day={d} />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-luna-card/80 text-lg font-bold">
                      <th scope="row" className="rounded-l-lg px-5 py-4 text-left text-luna-text">Tổng cộng</th>
                      <td className="px-5 py-4 text-luna-text"><Money value={report.direct_fee.value} unitClassName="text-xs" /></td>
                      <td className="px-5 py-4 text-luna-text"><Money value={report.auction_commission.value} unitClassName="text-xs" /></td>
                      <td className="px-5 py-4 text-luna-text"><Money value={report.consignment_fee.value} unitClassName="text-xs" /></td>
                      <td className="rounded-r-lg px-5 py-4 text-luna-primary"><Money value={report.total.value} unitClassName="text-xs" /></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <FinanceFooter />
    </div>
  )
}

function DayRow({ day }: { day: RevenueDay }) {
  return (
    <tr className="border-b border-white/5 text-sm">
      <th scope="row" className="px-5 py-3.5 text-left luna-num text-xs font-normal text-luna-body">{dmy(day.date)}</th>
      <td className="px-5 py-3.5 text-luna-text"><Money value={day.direct_fee} unitClassName="text-xs text-luna-muted" /></td>
      <td className="px-5 py-3.5 text-luna-text"><Money value={day.auction_commission} unitClassName="text-xs text-luna-muted" /></td>
      <td className="px-5 py-3.5 text-luna-text"><Money value={day.consignment_fee} unitClassName="text-xs text-luna-muted" /></td>
      <td className="px-5 py-3.5 font-semibold text-luna-primary"><Money value={day.total} unitClassName="text-xs" /></td>
    </tr>
  )
}

function RevenueKpi({ title, metric, accent = false }: { title: string; metric: RevenueMetric | undefined; accent?: boolean }) {
  const change = metric?.change
  return (
    <div className={`${financeCard} flex min-w-0 flex-col gap-3 p-5 [container-type:inline-size]`}>
      <p className="text-xs font-medium uppercase tracking-wider text-luna-body">{title}</p>
      <p className={`luna-num text-[clamp(1.25rem,8.5cqi,1.75rem)] font-bold leading-tight tracking-tight ${accent ? 'text-luna-primary' : 'text-luna-text'}`}>
        {metric ? <Money value={metric.value} unitClassName="text-base font-medium text-luna-body" /> : <span className="inline-block h-9 w-44 animate-pulse rounded-md bg-white/5 align-middle" />}
      </p>
      {metric &&
        (change == null ? (
          <p className="text-xs text-luna-muted">Chưa có dữ liệu kỳ trước</p>
        ) : (
          <p className={`flex items-center gap-1 text-xs font-semibold ${change >= 0 ? 'text-luna-primary' : 'text-luna-danger'}`}>
            <Icon name={change >= 0 ? 'arrow_upward' : 'arrow_downward'} className="text-sm!" />
            {change >= 0 ? '+' : '−'}
            {formatRate(Math.abs(change))} so với kỳ trước
          </p>
        ))}
    </div>
  )
}

/** Không có REPORT.REVENUE.VIEW */
function RestrictedReport() {
  return (
    <div className="flex flex-col gap-8">
      <section className={`${financeCard} flex flex-col items-center gap-3 px-6 py-16 text-center`}>
        <span className="grid size-12 place-items-center rounded-full bg-luna-card text-luna-body">
          <Icon name="lock" className="text-2xl" />
        </span>
        <h1 className="text-2xl font-semibold text-luna-text">Quyền truy cập bị giới hạn</h1>
        <p className="text-sm text-luna-body">Bạn chưa được ủy quyền xem báo cáo này.</p>
        <Link to="/staff/home" className="nx-gold mt-2 inline-flex min-h-10 items-center px-5">
          Về bảng điều khiển
        </Link>
      </section>
    </div>
  )
}
