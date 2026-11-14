import { Fragment, useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Pagination } from '../components/common/Pagination'
import { Photo } from '../components/staff/ReviewGallery'
import { auctionCard, auctionGhostButton } from '../components/staff-auction/auctionOpsStyles'
import { useNow } from '../hooks/useNow'
import { getErrorMessage } from '../services/apiError'
import { staffAuctionService } from '../services/staffAuctionService'
import type { SessionKind, SessionListItem, SessionListResponse, SessionSort, SessionStatus, SessionTab } from '../types/staffAuction'
import { formatDong, formatRate, pad2 } from '../utils/format'
import { STAFF_AUCTION_PATHS, staffAuctionMonitorPath } from '../utils/staffPaths'

const PAGE_SIZE = 5
const POLL_MS = 15_000

const hm = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false })
const dmy = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })
const decimal1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

const TABS: { value: SessionTab; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'LIVE', label: 'Đang diễn ra' },
  { value: 'UPCOMING', label: 'Sắp mở' },
  { value: 'ENDED', label: 'Đã kết thúc' },
]

const STATUS: Record<SessionStatus, { label: string; className: string; dot: string }> = {
  LIVE: { label: 'Đang diễn ra', className: 'bg-amber-300/10 text-amber-300 ring-amber-300/30', dot: 'bg-amber-300 animate-pulse' },
  LOCKED: { label: 'Đã chốt danh mục', className: 'bg-white/5 text-stone-200 ring-white/10', dot: 'bg-stone-200' },
  PREPARING: { label: 'Đang chuẩn bị', className: 'bg-white/5 text-stone-300 ring-white/10', dot: 'bg-stone-400' },
  CLOSED: { label: 'Đã đóng · đối soát', className: 'bg-red-900 text-red-300 ring-red-400/30', dot: 'bg-red-400' },
  SETTLED: { label: 'Đã hoàn tất', className: 'bg-white/5 text-stone-400 ring-white/10', dot: 'bg-stone-500' },
}

const KIND_LABEL: Record<SessionKind, string> = { REGULAR: 'Định kỳ', SPECIAL: 'Đặc biệt' }

const select =
  'h-11 w-full appearance-none rounded-lg border border-white/5 bg-[#03111c] pl-4 pr-10 text-sm font-semibold text-stone-100 focus:border-amber-300/60 focus:outline-none'

/** Danh sách & quản lý toàn bộ phiên đấu giá (Staff nhóm AUCTION) */
export function StaffSessionListPage() {
  const [tab, setTab] = useState<SessionTab>('ALL')
  const [status, setStatus] = useState<SessionStatus | ''>('')
  const [kind, setKind] = useState<SessionKind | ''>('')
  const [sort, setSort] = useState<SessionSort>('RECENT')
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [page, setPage] = useState(1)
  const [tick, setTick] = useState(0)
  const [data, setData] = useState<SessionListResponse | null>(null)
  const [focus, setFocus] = useState<SessionListItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const now = useNow()

  useEffect(() => {
    let active = true
    const params = { tab, sort, page, size: PAGE_SIZE, q: submitted || undefined, status: status || undefined, kind: kind || undefined }
    Promise.all([staffAuctionService.listSessions(params), staffAuctionService.listSessions({ tab: 'LIVE', sort: 'RECENT', page: 1, size: 1 })])
      .then(([list, live]) => {
        if (!active) return
        setData(list)
        setFocus(live.data[0] ?? null)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tab, sort, page, submitted, status, kind, tick])

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  const reset = useCallback((apply: () => void) => {
    apply()
    setPage(1)
    setExpanded(null)
  }, [])

  function search(e: FormEvent) {
    e.preventDefault()
    reset(() => setSubmitted(query.trim()))
  }

  /** Xuất toàn bộ phiên khớp bộ lọc hiện tại ra CSV */
  async function exportReport() {
    setExporting(true)
    try {
      const res = await staffAuctionService.listSessions({ tab, sort, page: 1, size: 500, q: submitted || undefined, status: status || undefined, kind: kind || undefined })
      const header = ['Tên phiên', 'Phụ trách', 'Loại', 'Danh mục', 'Số lô', 'Lô đã bán', 'Mở phiên', 'Đóng phiên', 'Trạng thái', 'Tổng khởi điểm', 'Tổng giá búa']
      const rows = res.data.map((s) => [
        s.name,
        s.host_name,
        KIND_LABEL[s.kind],
        s.category_label,
        String(s.lot_count),
        s.lots_sold == null ? '' : String(s.lots_sold),
        new Date(s.starts_at).toISOString(),
        new Date(s.ends_at).toISOString(),
        STATUS[s.status].label,
        String(s.total_opening),
        s.hammer_total == null ? '' : String(s.hammer_total),
      ])
      const csv = [header, ...rows].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n')
      const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'bao-cao-phien-dau-gia.csv'
      a.click()
      URL.revokeObjectURL(url)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setExporting(false)
    }
  }

  const k = data?.kpis
  const info = data?.pagination
  const from = info && info.total_items ? (info.page - 1) * info.size + 1 : 0
  const to = info ? Math.min(info.page * info.size, info.total_items) : 0

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em]">
            <span className="text-amber-300">Điều hành sàn đấu giá</span>
            <span className="text-stone-600">/</span>
            <span className="text-stone-400">Chu kỳ tháng {data?.month_label ?? ''}</span>
          </p>
          <h1 className="bm-ui-title mt-2 text-[2rem] text-stone-50 sm:text-[2.5rem]">Quản lý phiên đấu giá</h1>
          <p className="mt-1 max-w-2xl text-base text-stone-300">Theo dõi toàn bộ phiên đấu giá trực tuyến của sàn BLUEMOON theo chu kỳ và trạng thái vận hành.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void exportReport()} disabled={exporting || !data} className={`${auctionGhostButton} min-h-11`}>
            <Icon name="download" className="text-lg" /> {exporting ? 'Đang xuất…' : 'Xuất báo cáo'}
          </button>
          <Link to={STAFF_AUCTION_PATHS.schedule} className="nx-gold inline-flex min-h-11 items-center gap-2 px-5 text-base!">
            <Icon name="add_circle" className="text-xl!" /> Lên lịch phiên mới
          </Link>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
          <span>Không tải được danh sách phiên. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold text-red-200 underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Chỉ số chu kỳ" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi title="Phiên trực tiếp" icon="sensors" value={k && pad2(k.live_now)} unit={k && `/ ${pad2(k.sessions_today)} hôm nay`} note="Băng thông đặt giá ổn định" accentValue />
        <Kpi title="Lô chờ sàn" icon="inventory_2" value={k && String(k.lots_waiting_week)} unit="hiện vật quý" note={k && `${formatRate(k.appraisal_complete_rate, 0)} giám định hoàn tất`} />
        <Kpi
          title="Khởi điểm tích lũy"
          icon="paid"
          value={k && `${decimal1.format(k.opening_total / 1e9)} tỷ đ`}
          note={k && `${k.opening_growth >= 0 ? '+' : '−'}${decimal1.format(Math.abs(k.opening_growth) * 100)}% so với kỳ trước`}
        />
        <Kpi
          title="Tỷ lệ búa gõ thành công"
          icon="gavel"
          value={k && formatRate(k.hammer_rate)}
          unit="lô bán được"
          coral
          note={k && (k.hammer_rate >= k.hammer_target ? `Vượt mục tiêu ${formatRate(k.hammer_target, 0)}` : `Dưới mục tiêu ${formatRate(k.hammer_target, 0)}`)}
        />
      </section>

      <section className={`${auctionCard} flex flex-col gap-4 p-4 sm:p-5`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" aria-label="Nhóm phiên" className="relative flex gap-1 overflow-x-auto rounded-xl bg-[#03111c] p-1">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => reset(() => setTab(t.value))}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
                  tab === t.value ? 'bg-[#0a2537] text-amber-300' : 'text-stone-300 hover:text-stone-50'
                }`}
              >
                {t.label}
                <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs tabular-nums">{data ? pad2(data.counts[t.value]) : '–'}</span>
              </button>
            ))}
          </div>
          <label className="relative inline-flex items-center gap-2 text-sm text-stone-400">
            Sắp xếp:
            <select value={sort} onChange={(e) => reset(() => setSort(e.target.value as SessionSort))} className="appearance-none bg-transparent pr-6 font-semibold text-stone-100 focus:outline-none">
              <option value="RECENT">Thời gian gần nhất</option>
              <option value="VALUE_DESC">Giá trị cao nhất</option>
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-0 text-lg" />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_220px_220px]">
          <form role="search" onSubmit={search} className="relative">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xl text-stone-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={100}
              aria-label="Tìm phiên"
              placeholder="Tìm theo tên phiên, người phụ trách, danh mục…"
              className="h-11 w-full rounded-lg border border-white/5 bg-[#03111c] pl-10 pr-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none"
            />
          </form>
          <label className="relative">
            <span className="sr-only">Trạng thái</span>
            <select value={status} onChange={(e) => reset(() => setStatus(e.target.value as SessionStatus | ''))} className={select}>
              <option value="">Trạng thái: Tất cả</option>
              {(Object.keys(STATUS) as SessionStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS[s].label}
                </option>
              ))}
            </select>
            <Icon name="unfold_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-stone-400" />
          </label>
          <label className="relative">
            <span className="sr-only">Phân loại</span>
            <select value={kind} onChange={(e) => reset(() => setKind(e.target.value as SessionKind | ''))} className={select}>
              <option value="">Phân loại: Định kỳ & Đặc biệt</option>
              <option value="REGULAR">Định kỳ</option>
              <option value="SPECIAL">Đặc biệt</option>
            </select>
            <Icon name="filter_list" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-stone-400" />
          </label>
        </div>
      </section>

      <section className={`${auctionCard} overflow-hidden`}>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead className="text-xs font-bold uppercase tracking-[0.12em] text-stone-400">
              <tr>
                <th scope="col" className="px-5 py-4 font-bold">Tên phiên đấu giá</th>
                <th scope="col" className="px-4 py-4 font-bold">Danh mục / Lô</th>
                <th scope="col" className="px-4 py-4 font-bold">Khung thời gian</th>
                <th scope="col" className="px-4 py-4 text-right font-bold">Tổng khởi điểm / Doanh số</th>
                <th scope="col" className="px-4 py-4 font-bold">Trạng thái</th>
                <th scope="col" className="px-5 py-4 text-right font-bold">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!data && !error &&
                Array.from({ length: PAGE_SIZE }, (_, i) => (
                  <tr key={i} className="border-t border-white/5">
                    <td colSpan={6} className="px-5 py-4">
                      <div className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
                    </td>
                  </tr>
                ))}
              {data?.data.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-stone-400">
                    Không có phiên nào khớp bộ lọc.
                  </td>
                </tr>
              )}
              {data?.data.map((s) => (
                <Fragment key={s.session_id}>
                  <SessionRow session={s} expanded={expanded === s.session_id} onToggle={() => setExpanded((e) => (e === s.session_id ? null : s.session_id))} />
                  {expanded === s.session_id && <DetailRow session={s} />}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {info && info.total_items > 0 && (
          <div className="flex flex-col gap-3 border-t border-white/5 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-sm text-stone-300">
              Doanh số dự kiến tháng {data.month_label}: <b className="tabular-nums text-amber-300">{formatDong(data.month_expected_revenue)}</b>
              {k && (
                <>
                  {' '}
                  · Tỷ lệ thành công <b className="text-red-300">{formatRate(k.hammer_rate)}</b>
                </>
              )}
            </p>
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <span className="text-sm text-stone-400">
                Hiển thị {from} – {to} trong tổng số {info.total_items} phiên
              </span>
              <Pagination
                page={info.page}
                totalPages={info.total_pages}
                onChange={(p) => {
                  setPage(p)
                  setExpanded(null)
                }}
              />
            </div>
          </div>
        )}
      </section>

      <section aria-label="Thông tin vận hành" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <LiveFocus session={focus} now={now} />
        <div className={`${auctionCard} flex flex-col p-5`}>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-300">
            <Icon name="shield_lock" className="text-lg text-amber-300" /> Kiểm định pháp lý sàn · ISO/IEC 27001
          </p>
          <p className="mt-4 flex-1 text-sm leading-6 text-stone-300">
            Toàn bộ dữ liệu giá gõ búa, danh tính người trả giá ủy thác và biên bản bàn giao lưu ký đều được mã hóa và ký số tự động.
          </p>
          <p className="mt-4 flex items-center gap-2 text-xs text-stone-400">
            <span aria-hidden className="size-1.5 rounded-full bg-amber-300" /> Hệ thống ký quỹ: đảm bảo 100%
          </p>
        </div>
        <div className="flex flex-col rounded-2xl border border-red-400/15 bg-[linear-gradient(160deg,#2a1520_0%,#061b2a_60%)] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Hỗ trợ phiên đấu giá</p>
          <p className="mt-2 text-lg font-bold text-stone-50">Cần can thiệp khẩn cấp phiên đấu giá?</p>
          <p className="mt-2 flex-1 text-sm leading-6 text-stone-300">
            Chuyên viên điều hành có thể tạm dừng nhận giá, rút lượt đặt giá lỗi hoặc khóa tài khoản vi phạm ngay trong màn giám sát.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 [&>*]:flex-1 [&>*]:whitespace-nowrap">
            <Link to={focus?.live_lot ? staffAuctionMonitorPath(focus.live_lot.auction_id) : STAFF_AUCTION_PATHS.monitor} className={`${auctionGhostButton} min-h-11`}>
              <Icon name="pause_circle" className="text-lg" /> Tạm dừng phiên
            </Link>
            <Link
              to={STAFF_AUCTION_PATHS.monitor}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-red-500/90 px-3 text-sm font-bold text-white transition hover:bg-red-500"
            >
              <Icon name="emergency" className="text-lg" /> Xử lý sự cố
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}

function Kpi({ title, icon, value, unit, note, accentValue = false, coral = false }: { title: string; icon: string; value?: string; unit?: string; note: ReactNode; accentValue?: boolean; coral?: boolean }) {
  return (
    <div className={`${auctionCard} flex flex-col p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-stone-300">{title}</p>
        <Icon name={icon} className="text-xl text-amber-300" />
      </div>
      <p className="mt-3 flex flex-wrap items-baseline gap-2">
        <span className={`text-3xl font-bold tabular-nums ${coral ? 'text-red-400' : accentValue ? 'text-amber-300' : 'text-stone-50'}`}>{value ?? '–'}</span>
        {unit && <span className="text-sm text-stone-400">{unit}</span>}
      </p>
      <p className="mt-3 text-xs text-stone-400">{note ?? ' '}</p>
    </div>
  )
}

function SessionRow({ session: s, expanded, onToggle }: { session: SessionListItem; expanded: boolean; onToggle: () => void }) {
  const st = STATUS[s.status]
  const ended = s.status === 'CLOSED' || s.status === 'SETTLED'
  const sameDay = dmy.format(new Date(s.starts_at)) === dmy.format(new Date(s.ends_at))
  let action: ReactNode
  if (s.status === 'LIVE' && s.live_lot) {
    action = (
      <Link to={staffAuctionMonitorPath(s.live_lot.auction_id)} className="nx-gold inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap px-4 text-sm!">
        <Icon name="sensors" className="text-lg!" /> Vào giám sát
      </Link>
    )
  } else if (s.status === 'PREPARING') {
    action = (
      <Link to={STAFF_AUCTION_PATHS.schedule} className={`${auctionGhostButton} whitespace-nowrap`}>
        <Icon name="low_priority" className="text-lg" /> Sắp xếp lô
      </Link>
    )
  } else {
    action = (
      <button type="button" onClick={onToggle} aria-expanded={expanded} className={`${auctionGhostButton} whitespace-nowrap`}>
        <Icon name={ended ? 'receipt_long' : 'checklist'} className="text-lg" />
        {ended ? 'Xem kết quả' : 'Kiểm tra lô'}
        <Icon name={expanded ? 'expand_less' : 'expand_more'} className="text-lg" />
      </button>
    )
  }
  return (
    <tr className={`border-t border-white/5 transition hover:bg-white/[0.02] ${s.status === 'LIVE' ? 'bg-amber-300/[0.03]' : ''}`}>
      <td className="relative py-4 pl-5 pr-4">
        {s.status === 'LIVE' && <span aria-hidden className="absolute inset-y-4 left-0 w-1 rounded-r-full bg-amber-300" />}
        <p className="font-bold text-stone-50">{s.name}</p>
        <p className="mt-1 text-xs text-stone-400">
          Phụ trách: {s.host_name} · {KIND_LABEL[s.kind]}
        </p>
      </td>
      <td className="px-4 py-4">
        <span className="inline-block rounded-md bg-[#0a2537] px-2 py-1 text-xs text-stone-200">{s.category_label}</span>
        <p className={`mt-1.5 text-xs ${ended ? 'font-semibold text-red-300' : 'text-stone-400'}`}>
          {ended && s.lots_sold != null ? `Đã bán ${s.lots_sold}/${s.lot_count} lô` : `${s.lot_count} lô`}
        </p>
      </td>
      <td className="px-4 py-4 text-sm">
        <p className="flex items-center gap-1.5 whitespace-nowrap tabular-nums text-stone-100">
          <Icon name={ended ? 'task_alt' : s.status === 'LIVE' ? 'play_circle' : 'event'} className={`text-base ${s.status === 'LIVE' ? 'text-amber-300' : 'text-stone-400'}`} />
          {hm.format(new Date(s.starts_at))} – {hm.format(new Date(s.ends_at))}
        </p>
        <p className="mt-1 text-xs tabular-nums text-stone-400">
          {dmy.format(new Date(s.starts_at))}
          {!sameDay && ` → ${dmy.format(new Date(s.ends_at))}`}
        </p>
      </td>
      <td className="px-4 py-4 text-right">
        <p className={`text-lg font-bold tabular-nums ${ended ? 'text-red-300' : 'text-stone-50'}`}>{formatDong(s.hammer_total ?? s.total_opening)}</p>
        <p className={`mt-1 text-xs ${s.status === 'LIVE' ? 'text-amber-300' : 'text-stone-400'}`}>
          {ended ? `Khởi điểm: ${formatDong(s.total_opening)}` : s.ops_note}
        </p>
      </td>
      <td className="px-4 py-4">
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.className}`}>
          <span aria-hidden className={`size-1.5 rounded-full ${st.dot}`} /> {st.label}
        </span>
      </td>
      <td className="py-4 pl-4 pr-5 text-right">{action}</td>
    </tr>
  )
}

/** Chi tiết mở rộng cho phiên sắp mở (kiểm tra lô) hoặc đã kết thúc (kết quả) */
function DetailRow({ session: s }: { session: SessionListItem }) {
  const ended = s.lots_sold != null
  const items: [string, string][] = ended
    ? [
        ['Lô bán được', `${s.lots_sold}/${s.lot_count} (${formatRate((s.lots_sold ?? 0) / s.lot_count)})`],
        ['Tổng giá búa', formatDong(s.hammer_total ?? 0)],
        ['So với khởi điểm', `+${formatRate((s.hammer_total ?? 0) / s.total_opening - 1)}`],
        ['Tình trạng', s.ops_note],
      ]
    : [
        ['Số lô', String(s.lot_count)],
        ['Người tham gia đã cọc', String(s.registered_bidders)],
        ['Tổng khởi điểm', formatDong(s.total_opening)],
        ['Ghi chú vận hành', s.ops_note],
      ]
  return (
    <tr className="bg-[#03111c]/60">
      <td colSpan={6} className="px-5 pb-5 pt-1">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {items.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white/[0.03] p-3">
              <dt className="text-xs text-stone-400">{k}</dt>
              <dd className="mt-1 text-sm font-bold tabular-nums text-stone-50">{v}</dd>
            </div>
          ))}
        </dl>
      </td>
    </tr>
  )
}

function LiveFocus({ session, now }: { session: SessionListItem | null; now: number }) {
  const lot = session?.live_lot
  if (!session || !lot) {
    return (
      <div className={`${auctionCard} p-5`}>
        <p className="text-xs font-bold uppercase tracking-wider text-stone-300">Tâm điểm live</p>
        <p className="mt-4 text-sm text-stone-400">Hiện không có phiên nào đang diễn ra.</p>
      </div>
    )
  }
  const left = Math.max(0, Math.floor((Date.parse(lot.ends_at) - now) / 1000))
  return (
    <Link to={staffAuctionMonitorPath(lot.auction_id)} className={`${auctionCard} flex flex-col p-5 transition hover:border-amber-300/30`}>
      <p className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-stone-300">
        <span className="inline-flex items-center gap-2">
          <Icon name="timer" className="text-lg text-amber-300" /> Tâm điểm live · Lô {pad2(lot.lot_no)}
        </span>
        <span className="truncate normal-case tracking-normal text-amber-300">{session.name}</span>
      </p>
      <div className="mt-4 flex items-center gap-3">
        <Photo url={lot.image_url} alt={lot.title} className="size-16 shrink-0 rounded-lg object-cover" />
        <div className="min-w-0">
          <p className="truncate font-bold text-stone-50">{lot.title}</p>
          <p className="text-xs text-stone-400">Giá hiện tại chạm trần</p>
          <p className="text-xl font-bold tabular-nums text-amber-300">{formatDong(lot.current_price)}</p>
        </div>
      </div>
      <p className="mt-4 flex items-center justify-between text-xs text-stone-400">
        <span>{session.ops_note}</span>
        <span className="font-bold tabular-nums text-amber-300">
          {pad2(Math.floor(left / 3600))}:{pad2(Math.floor((left % 3600) / 60))}:{pad2(left % 60)}
        </span>
      </p>
    </Link>
  )
}
