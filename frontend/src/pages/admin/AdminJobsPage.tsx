import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { adminCard, timeAgo } from '../../components/admin/staffAdminConfig'
import { formatClock } from '../../components/admin/webhookConfig'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { USE_MOCK } from '../../services/config'
import { backgroundJobService } from '../../services/backgroundJobService'
import type { BackgroundJob, BackgroundJobList, JobRunList, JobStatus } from '../../types/backgroundJob'
import { formatRate, pad2 } from '../../utils/format'

const REFRESH_S = 30

const STATUS: Record<JobStatus, { label: string; icon: string; pill: string; text: string; dot: string; row: string }> = {
  OK: { label: 'Chạy bình thường', icon: 'check_circle', pill: 'border-luna-primary/40 bg-luna-primary/5 text-luna-primary', text: 'text-luna-text', dot: 'bg-luna-primary', row: '' },
  LAGGING: { label: 'Chậm', icon: 'hourglass_top', pill: 'border-luna-warning/50 bg-luna-warning/10 text-luna-warning', text: 'text-luna-warning', dot: 'bg-luna-warning', row: 'bg-luna-warning/[0.04]' },
  NOT_RUN: { label: 'Chưa chạy', icon: 'schedule', pill: 'border-luna-line bg-luna-elevated text-luna-body', text: 'text-luna-body', dot: 'bg-luna-line', row: '' },
  FAILED: { label: 'Lỗi', icon: 'cancel', pill: 'border-luna-danger/50 bg-luna-danger-fill/70 text-luna-danger', text: 'text-luna-danger', dot: 'bg-luna-danger', row: 'bg-luna-danger-fill/15' },
}

type Period = 'FAST' | 'MINUTE'
const PERIODS: Record<Period, { label: string; test: (ms: number) => boolean }> = {
  FAST: { label: 'Dưới 30 giây', test: (ms) => ms < 30_000 },
  MINUTE: { label: 'Từ 30 giây trở lên', test: (ms) => ms >= 30_000 },
}

const fmtInterval = (ms: number | null) => (ms == null ? 'Theo lịch cron' : ms < 60_000 ? `${ms / 1000} giây / lần` : `${ms / 60_000} phút / lần`)
const fmtDuration = (ms: number | null) => (ms == null ? '—' : ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`)
/** Job chưa chạy kể từ khi khởi động backend thì chưa có giờ chạy */
const clock = (iso: string | null, withDate?: boolean) => (iso ? formatClock(iso, withDate) : 'Chưa chạy')

function Kpi({ label, icon, tone, children, foot }: { label: string; icon: string; tone: 'plain' | 'cyan' | 'orange' | 'coral'; children: React.ReactNode; foot?: React.ReactNode }) {
  const iconCls = { plain: 'bg-luna-card text-luna-text', cyan: 'bg-luna-primary/10 text-luna-primary', orange: 'bg-luna-warning/15 text-luna-warning', coral: 'bg-luna-danger-fill text-luna-danger' }[tone]
  return (
    <div className={`${adminCard} flex flex-col gap-4 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-luna-body">{label}</p>
        <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-lg ${iconCls}`}>
          <Icon name={icon} className="text-xl" />
        </span>
      </div>
      <div className="flex flex-wrap items-baseline gap-2">{children}</div>
      {foot && <div className="mt-auto text-xs text-luna-body">{foot}</div>}
    </div>
  )
}

function csvCell(v: unknown) {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function exportReport(list: BackgroundJobList) {
  const header = ['Tác vụ', 'Handler', 'Chu kỳ', 'Lần chạy gần nhất', 'Thời gian chạy (ms)', 'Ngưỡng (ms)', 'Trạng thái', 'Kết quả', 'Bản ghi']
  const rows = list.jobs.map((j) =>
    [j.name, j.handler, fmtInterval(j.interval_ms), clock(j.last_run_at, true), j.duration_ms, j.sla_ms, STATUS[j.status].label, j.result_note, j.processed_note].map(csvCell).join(','),
  )
  const blob = new Blob(['﻿' + [header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `trang-thai-tac-vu-nen-${list.checked_at.slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function RunsDrawer({ job, onClose }: { job: BackgroundJob; onClose: () => void }) {
  const [data, setData] = useState<JobRunList | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    backgroundJobService
      .listJobRuns(job.name)
      .then((d) => active && setData(d))
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [job.name])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const s = STATUS[job.status]
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#010a11]/60 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="job-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[480px] flex-col border-l border-white/10 bg-luna-surface shadow-[-24px_0_60px_rgb(1_10_17/0.6)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-white/5 p-5">
          <div className="min-w-0">
            <h2 id="job-title" className="flex flex-wrap items-center gap-2 font-mono text-base font-bold text-luna-text">
              {job.name}
              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-sans text-[11px] font-semibold ${s.pill}`}>
                <Icon name={s.icon} className="text-xs!" />
                {s.label}
              </span>
            </h2>
            <p className="mt-1 break-all font-mono text-xs text-luna-muted">{job.handler}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-9 place-items-center rounded-lg text-luna-body hover:bg-white/5 hover:text-luna-text">
            <Icon name="close" className="text-xl" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">
          <p className="text-sm leading-6 text-luna-body">{job.description}</p>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              ['Chu kỳ', fmtInterval(job.interval_ms)],
              ['Ngưỡng an toàn', fmtDuration(job.sla_ms)],
              ['Lần gần nhất', fmtDuration(job.duration_ms)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-luna-bg px-2 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-luna-muted">{k}</dt>
                <dd className="mt-1 font-mono text-xs font-semibold text-luna-text">{v}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-6 text-xs font-semibold uppercase tracking-[0.1em] text-luna-body">Các lần chạy gần nhất</h3>
          {error && <p className="mt-3 text-sm text-luna-danger">{error}</p>}
          {!data && !error && <div className="mt-3 h-64 animate-pulse rounded-lg bg-white/[0.03]" />}
          <ol className="mt-3 flex flex-col gap-2">
            {data?.runs.map((r) => {
              const rs = STATUS[r.status]
              return (
                <li key={r.started_at} className={`rounded-lg border p-3 ${r.status === 'OK' ? 'border-white/5 bg-luna-bg' : r.status === 'FAILED' ? 'border-luna-danger/30 bg-luna-danger-fill/30' : 'border-luna-warning/30 bg-luna-warning/[0.06]'}`}>
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className="text-luna-text">{formatClock(r.started_at, true)}</span>
                    <span className={`flex items-center gap-1 ${rs.text === 'text-luna-text' ? 'text-luna-primary' : rs.text}`}>
                      <Icon name={rs.icon} className="text-sm!" />
                      {fmtDuration(r.duration_ms)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-luna-body">{r.message}</p>
                </li>
              )
            })}
          </ol>
        </div>
        <footer className="flex items-start gap-2 border-t border-white/5 p-5 text-xs leading-5 text-luna-muted">
          <Icon name="lock" className="text-base" />
          Tác vụ chạy theo lịch của hệ thống, không kích hoạt thủ công. Lỗi kéo dài cần xử lý ở phía hạ tầng hoặc đối tác.
        </footer>
      </aside>
    </div>
  )
}

/** Giám sát các tác vụ nền (scheduler) của backend: chu kỳ, thời gian chạy, kết quả. Chỉ xem. */
export function AdminJobsPage() {
  const [params, setParams] = useSearchParams()
  const statusParam = params.get('status')
  const status = statusParam === 'OK' || statusParam === 'LAGGING' || statusParam === 'FAILED' ? statusParam : undefined
  const periodParam = params.get('period')
  const period = periodParam === 'FAST' || periodParam === 'MINUTE' ? periodParam : undefined
  const keyword = (params.get('q') ?? '').trim().toLowerCase()

  const [data, setData] = useState<BackgroundJobList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [openName, setOpenName] = useState<string | null>(null)
  const [nextAt, setNextAt] = useState(() => Date.now() + REFRESH_S * 1000)
  const now = useNow(1000)

  useEffect(() => {
    let active = true
    backgroundJobService
      .listBackgroundJobs()
      .then((d) => {
        if (!active) return
        setData(d)
        setError(null)
      })
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [tick])

  // Tự làm mới mỗi 30 giây; bấm "Làm mới" thì đặt lại bộ đếm
  useEffect(() => {
    const id = window.setTimeout(() => {
      setTick((t) => t + 1)
      setNextAt(Date.now() + REFRESH_S * 1000)
    }, Math.max(0, nextAt - Date.now()))
    return () => window.clearTimeout(id)
  }, [nextAt])

  function refresh() {
    setTick((t) => t + 1)
    setNextAt(Date.now() + REFRESH_S * 1000)
  }

  function update(key: string, value: string | undefined) {
    const sp = new URLSearchParams(params)
    if (value) sp.set(key, value)
    else sp.delete(key)
    setParams(sp)
  }

  const jobs = data?.jobs
  const count = (s?: JobStatus) => jobs?.filter((j) => !s || j.status === s).length ?? 0
  const lagging = jobs?.filter((j) => j.status === 'LAGGING') ?? []
  const failed = jobs?.filter((j) => j.status === 'FAILED') ?? []
  const okRate = jobs?.length ? count('OK') / jobs.length : 0
  const rows = jobs?.filter(
    (j) =>
      (!status || j.status === status) &&
      (!period || PERIODS[period].test(j.interval_ms ?? 0)) &&
      (!keyword || j.name.toLowerCase().includes(keyword) || j.description.toLowerCase().includes(keyword)),
  )
  const open = jobs?.find((j) => j.name === openName) ?? null
  const remain = Math.max(0, Math.ceil((nextAt - now) / 1000))
  const tabs: { id?: JobStatus; label: string }[] = [{ label: 'Tất cả' }, { id: 'OK', label: 'Chạy bình thường' }, { id: 'LAGGING', label: 'Chậm' }, { id: 'FAILED', label: 'Lỗi' }]

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="bm-ui-title flex flex-wrap items-center gap-3 text-[2rem] text-luna-text sm:text-[2.5rem]">
            Giám sát tác vụ nền
            <span className="rounded-md border border-white/10 bg-luna-card px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-[0.1em] text-luna-primary">Scheduler</span>
            {USE_MOCK && <span className="nx-tag nx-tag-rust">Dữ liệu mẫu</span>}
          </h1>
          <p className="mt-1 max-w-3xl text-base text-luna-body">
            Theo dõi chu kỳ thực thi, thời gian xử lý và kết quả của các tác vụ tự động trong hệ thống sàn đấu giá Luna Cyana.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-surface px-3 font-mono text-xs text-luna-body" aria-live="off">
            <span aria-hidden className="size-2 rounded-full bg-luna-primary" />
            Tự động làm mới sau {remain}s
          </span>
          <button type="button" onClick={refresh} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:border-luna-primary/40 hover:text-luna-primary">
            <Icon name="refresh" className="text-lg" />
            Làm mới dữ liệu
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && exportReport(data)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:border-luna-primary/40 hover:text-luna-primary disabled:opacity-50"
          >
            <Icon name="download" className="text-lg" />
            Xuất báo cáo trạng thái
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được trạng thái tác vụ. {error}</span>
          <button type="button" onClick={refresh} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Tổng quan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Tổng số tác vụ nền" icon="memory" tone="plain" foot={data && `Kiểm tra lúc ${formatClock(data.checked_at)}`}>
          <p className="text-[2.25rem] font-bold leading-none text-luna-text tabular-nums">{jobs ? pad2(jobs.length) : '–'}</p>
          <span className="font-mono text-xs text-luna-muted">tác vụ định kỳ</span>
        </Kpi>
        <Kpi
          label="Chạy bình thường"
          icon="check_circle"
          tone="cyan"
          foot={
            <span className="block h-1.5 overflow-hidden rounded-full bg-white/5">
              <span className="block h-full rounded-full bg-luna-primary transition-all" style={{ width: `${okRate * 100}%` }} />
            </span>
          }
        >
          <p className="text-[2.25rem] font-bold leading-none text-luna-primary tabular-nums">{jobs ? pad2(count('OK')) : '–'}</p>
          <span className="font-mono text-xs text-luna-primary/80">({formatRate(okRate)})</span>
        </Kpi>
        <Kpi
          label="Tác vụ bị chậm"
          icon="hourglass_top"
          tone="orange"
          foot={lagging[0] && <span className="font-mono">Thời gian chạy {fmtDuration(lagging[0].duration_ms)} (ngưỡng {fmtDuration(lagging[0].sla_ms)})</span>}
        >
          <p className="text-[2.25rem] font-bold leading-none text-luna-warning tabular-nums">{jobs ? pad2(lagging.length) : '–'}</p>
          {lagging[0] && <span className="font-mono text-xs text-luna-warning">{lagging[0].name}</span>}
        </Kpi>
        <Kpi
          label="Tác vụ gặp lỗi"
          icon="error"
          tone="coral"
          foot={
            failed[0] && (
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-luna-danger">{failed[0].result_note}</span>
                <button type="button" onClick={() => setOpenName(failed[0].name)} className="shrink-0 font-semibold text-luna-primary hover:text-luna-primary-soft">
                  Xem log
                </button>
              </span>
            )
          }
        >
          <p className="text-[2.25rem] font-bold leading-none text-luna-danger tabular-nums">{jobs ? pad2(failed.length) : '–'}</p>
          {failed[0] && <span className="font-mono text-xs text-luna-danger">{failed[0].name}</span>}
        </Kpi>
      </section>

      <section aria-label="Bộ lọc" className={`${adminCard} flex flex-col gap-3 p-4 lg:flex-row lg:items-center`}>
        <div className="relative lg:w-64">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          <input
            type="search"
            defaultValue={params.get('q') ?? ''}
            onChange={(e) => update('q', e.target.value.trim() || undefined)}
            aria-label="Tìm tác vụ"
            placeholder="Tìm tên tác vụ…"
            className="h-11 w-full rounded-lg border border-white/10 bg-luna-bg pl-10 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
          />
        </div>
        <div role="tablist" aria-label="Trạng thái" className="flex flex-1 flex-wrap gap-1 rounded-lg bg-luna-bg p-1">
          {tabs.map((t) => {
            const active = t.id === status
            return (
              <button
                key={t.label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => update('status', t.id)}
                className={`min-h-9 rounded-md px-3 text-sm font-semibold transition ${active ? 'bg-luna-card text-luna-primary' : 'text-luna-body hover:text-luna-text'}`}
              >
                {t.label} ({jobs ? count(t.id) : '…'})
              </button>
            )
          })}
        </div>
        <label className="flex items-center gap-2 text-sm text-luna-body">
          Chu kỳ:
          <select
            value={period ?? ''}
            onChange={(e) => update('period', e.target.value || undefined)}
            className="h-11 rounded-lg border border-white/10 bg-luna-bg px-3 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none [color-scheme:dark]"
          >
            <option value="">Tất cả chu kỳ</option>
            {(Object.keys(PERIODS) as Period[]).map((p) => (
              <option key={p} value={p}>
                {PERIODS[p].label}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section aria-label="Danh sách tác vụ" className={`${adminCard} overflow-hidden`}>
        {!rows && !error && (
          <div className="flex flex-col gap-3 p-5">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-white/[0.03]" />
            ))}
          </div>
        )}
        {rows && rows.length === 0 && <p className="py-16 text-center text-sm text-luna-muted">Không có tác vụ nào khớp bộ lọc.</p>}
        {rows && rows.length > 0 && (
          <ul className="flex flex-col md:hidden">
            {rows.map((j) => {
              const s = STATUS[j.status]
              return (
                <li key={j.name} className={`flex flex-col gap-2 border-b border-white/5 p-4 last:border-b-0 ${s.row}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className={`flex items-center gap-2 font-mono text-sm font-bold ${s.text}`}>
                      <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${s.dot}`} />
                      {j.name}
                    </p>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${s.pill}`}>
                      <Icon name={s.icon} className="text-xs!" />
                      {s.label}
                    </span>
                  </div>
                  <p className="text-xs leading-5 text-luna-muted">{j.description}</p>
                  <p className="font-mono text-xs text-luna-body">
                    {fmtInterval(j.interval_ms)} · {clock(j.last_run_at)} · {fmtDuration(j.duration_ms)}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-xs font-semibold ${j.status === 'OK' ? 'text-luna-text' : s.text}`}>
                      {j.result_note} <span className="font-normal text-luna-muted">· {j.processed_note}</span>
                    </p>
                    <button type="button" onClick={() => setOpenName(j.name)} className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-luna-card px-3 text-xs font-semibold text-luna-text">
                      Xem log
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {rows && rows.length > 0 && (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/5 bg-luna-bg/60 text-xs font-semibold uppercase tracking-[0.08em] text-luna-body">
                  <th scope="col" className="py-4 pl-5 pr-3">Tên tác vụ</th>
                  <th scope="col" className="px-3 py-4">Chu kỳ</th>
                  <th scope="col" className="px-3 py-4">Lần chạy gần nhất</th>
                  <th scope="col" className="px-3 py-4">Kết quả & bản ghi</th>
                  <th scope="col" className="px-3 py-4">Thời gian chạy</th>
                  <th scope="col" className="px-3 py-4">Trạng thái</th>
                  <th scope="col" className="py-4 pl-3 pr-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((j) => {
                  const s = STATUS[j.status]
                  const bad = j.status !== 'OK'
                  return (
                    <tr key={j.name} className={`border-b border-white/5 last:border-b-0 ${s.row}`}>
                      <td className="max-w-80 py-4 pl-5 pr-3">
                        <p className={`flex items-center gap-2 font-mono text-sm font-bold ${s.text}`}>
                          <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${s.dot}`} />
                          {j.name}
                        </p>
                        <p className="mt-0.5 pl-3.5 text-xs leading-5 text-luna-muted">{j.description}</p>
                      </td>
                      <td className="px-3 py-4">
                        <span className="whitespace-nowrap rounded bg-luna-bg px-2 py-1 font-mono text-xs text-luna-text">{fmtInterval(j.interval_ms)}</span>
                      </td>
                      <td className="px-3 py-4 font-mono text-sm">
                        <p className="text-luna-text">{clock(j.last_run_at)}</p>
                        <p className={`text-xs ${j.status === 'FAILED' ? 'text-luna-danger' : 'text-luna-muted'}`}>
                          {j.status === 'FAILED' && j.attempt ? `Thất bại ${j.attempt}/${j.max_attempts} lần thử` : timeAgo(j.last_run_at, now)}
                        </p>
                      </td>
                      <td className="max-w-60 px-3 py-4">
                        <p className={`text-sm font-semibold ${bad ? s.text : 'text-luna-text'}`}>{j.result_note}</p>
                        <p className="mt-0.5 font-mono text-xs text-luna-muted">{j.processed_note}</p>
                      </td>
                      <td className="px-3 py-4 font-mono text-sm">
                        <p className={bad ? `font-bold ${s.text}` : 'text-luna-primary'}>{fmtDuration(j.duration_ms)}</p>
                        {bad && <p className="text-[11px] text-luna-muted">ngưỡng an toàn &lt; {fmtDuration(j.sla_ms)}</p>}
                      </td>
                      <td className="px-3 py-4">
                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${s.pill}`}>
                          <Icon name={s.icon} className="text-sm!" />
                          {s.label}
                        </span>
                      </td>
                      <td className="py-4 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => setOpenName(j.name)}
                          className={
                            j.status === 'FAILED'
                              ? 'nx-gold inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap px-3 text-xs'
                              : 'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-luna-card px-3 text-xs font-semibold text-luna-text hover:border-luna-primary/40 hover:text-luna-primary'
                          }
                        >
                          <Icon name="terminal" className="text-sm!" />
                          Xem log
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-col gap-2 border-t border-white/5 px-5 py-4 text-xs text-luna-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2">
            <Icon name="lock" className="text-base" />
            Chế độ giám sát: tác vụ chạy theo lịch của hệ thống, không kích hoạt thủ công ngoài chu kỳ.
          </p>
          {rows && jobs && (
            <p className="font-mono">
              Hiển thị {rows.length} / {jobs.length} tác vụ
            </p>
          )}
        </div>
      </section>

      {open && <RunsDrawer job={open} onClose={() => setOpenName(null)} />}
    </div>
  )
}
