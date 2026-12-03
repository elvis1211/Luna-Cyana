import { Fragment, useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { auctionCard, auctionGhostButton } from '../../../components/staff/auction/auctionOpsStyles'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import type { SessionKind, SessionListItem, SessionListResponse, SessionSort, SessionStatus, SessionTab } from '../../../types/staffAuction'
import { formatCount, formatDong, formatRate } from '../../../utils/format'
import { STAFF_AUCTION_PATHS, staffAuctionMonitorPath, staffSessionDraftPath, staffSessionEditPath } from '../../../utils/staffPaths'

const PAGE_SIZE = 10
const POLL_MS = 15_000

const hm = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false })
const dmy = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })

const TABS: { value: SessionTab; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'LIVE', label: 'Đang diễn ra' },
  { value: 'UPCOMING', label: 'Sắp mở' },
  { value: 'ENDED', label: 'Đã kết thúc' },
  { value: 'DRAFT', label: 'Bản nháp' },
]

const STATUS: Record<SessionStatus, { label: string; className: string; dot: string }> = {
  LIVE: { label: 'Đang diễn ra', className: 'bg-luna-primary/10 text-luna-primary ring-luna-primary/30', dot: 'bg-luna-primary animate-pulse' },
  LOCKED: { label: 'Đã chốt danh mục', className: 'bg-white/5 text-luna-text ring-white/10', dot: 'bg-luna-text' },
  PREPARING: { label: 'Đang chuẩn bị', className: 'bg-white/5 text-luna-body ring-white/10', dot: 'bg-luna-muted' },
  CLOSED: { label: 'Đã đóng · đối soát', className: 'bg-luna-danger-fill text-luna-danger ring-luna-danger/30', dot: 'bg-luna-danger' },
  SETTLED: { label: 'Đã hoàn tất', className: 'bg-white/5 text-luna-muted ring-white/10', dot: 'bg-luna-muted' },
  DRAFT: { label: 'Bản nháp · chưa công khai', className: 'bg-white/5 text-luna-body ring-white/10', dot: 'bg-luna-warning' },
}

const KIND_LABEL: Record<SessionKind, string> = { REGULAR: 'Định kỳ', SPECIAL: 'Đặc biệt' }

/** Nút thao tác trong bảng: cùng bề ngang để cột Thao tác thẳng hàng */
const rowAction =
  'inline-flex h-9 w-36 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary'
const rowGhost = `${rowAction} border-white/10 bg-luna-card text-luna-text hover:border-luna-primary/40 hover:text-luna-primary`
/** Phiên đang chạy: viền cyan nhạt, nút cyan đặc duy nhất trên trang là "Lên lịch phiên mới" */
const rowLive = `${rowAction} border-luna-primary/40 bg-luna-primary/10 text-luna-primary hover:border-luna-primary`

/** Nút trên đầu trang: cao 40px như dashboard */
const headButton =
  'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary'

const select =
  'h-10 w-full appearance-none rounded-md border border-luna-line bg-luna-bg pl-3 pr-10 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none'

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
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    let active = true
    const params = { tab, sort, page, size: PAGE_SIZE, q: submitted || undefined, status: status || undefined, kind: kind || undefined }
    staffAuctionService
      .listSessions(params)
      .then((list) => {
        if (!active) return
        setData(list)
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
          <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Quản lý phiên đấu giá</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-luna-body">
            Theo dõi toàn bộ phiên đấu giá trực tuyến của sàn Luna Cyana theo chu kỳ và trạng thái vận hành.
            {data?.month_label && <> Chu kỳ tháng <span className="luna-num font-semibold text-luna-text">{data.month_label}</span>.</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void exportReport()} disabled={exporting || !data} className={headButton}>
            <Icon name="download" className="text-lg" /> {exporting ? 'Đang xuất…' : 'Xuất báo cáo'}
          </button>
          <Link
            to={STAFF_AUCTION_PATHS.schedule}
            className="nx-gold inline-flex h-10 items-center gap-2 px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary"
          >
            <Icon name="add_circle" className="text-xl!" /> Lên lịch phiên mới
          </Link>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được danh sách phiên. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold text-luna-danger underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Bộ lọc phiên" className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" aria-label="Nhóm phiên" className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] shadow-[inset_0_-1px_0_var(--color-luna-line)]">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => reset(() => setTab(t.value))}
                className={`inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                  tab === t.value ? 'border-luna-primary text-luna-text' : 'border-transparent text-luna-body hover:text-luna-text'
                }`}
              >
                {t.label}
                <span className={`luna-num text-xs ${tab === t.value ? 'text-luna-primary' : 'text-luna-muted'}`}>{data ? formatCount(data.counts[t.value] ?? 0) : '–'}</span>
              </button>
            ))}
          </div>
          <label className="relative inline-flex items-center gap-2 text-sm text-luna-muted">
            Sắp xếp:
            <select value={sort} onChange={(e) => reset(() => setSort(e.target.value as SessionSort))} className="appearance-none bg-transparent pr-6 font-semibold text-luna-text focus:outline-none">
              <option value="RECENT">Thời gian gần nhất</option>
              <option value="VALUE_DESC">Giá trị cao nhất</option>
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-0 text-lg" />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_220px_220px]">
          <form role="search" onSubmit={search} className="relative">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xl text-luna-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={100}
              aria-label="Tìm phiên"
              placeholder="Tìm theo tên phiên, người phụ trách, danh mục…"
              className="h-10 w-full rounded-md border border-luna-line bg-luna-bg pl-10 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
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
            <Icon name="unfold_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          </label>
          <label className="relative">
            <span className="sr-only">Phân loại</span>
            <select value={kind} onChange={(e) => reset(() => setKind(e.target.value as SessionKind | ''))} className={select}>
              <option value="">Phân loại: Tất cả</option>
              <option value="REGULAR">Định kỳ</option>
              <option value="SPECIAL">Đặc biệt</option>
            </select>
            <Icon name="filter_list" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          </label>
        </div>
      </section>

      <section className={`${auctionCard} overflow-hidden`}>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[1040px] table-fixed text-left">
            <colgroup>
              <col />
              <col className="w-[9rem]" />
              <col className="w-[8.5rem]" />
              <col className="w-[11.5rem]" />
              <col className="w-[11.5rem]" />
              <col className="w-[11.5rem]" />
            </colgroup>
            <thead className="border-b border-luna-line text-xs font-medium uppercase tracking-wider text-luna-body">
              <tr className="[&>th]:whitespace-nowrap">
                <th scope="col" className="px-5 py-3 font-medium">Tên phiên đấu giá</th>
                <th scope="col" className="px-4 py-3 font-medium">Danh mục / Lô</th>
                <th scope="col" className="px-4 py-3 font-medium">Khung thời gian</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Khởi điểm / Doanh số</th>
                <th scope="col" className="px-4 py-3 font-medium">Trạng thái</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Thao tác</th>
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
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-luna-muted">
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
            <p className="text-sm text-luna-body">
              Doanh số dự kiến tháng {data.month_label}: <b className="luna-num font-semibold text-luna-primary">{formatDong(data.month_expected_revenue)}</b>
              {k && (
                <>
                  {' '}
                  · Tỷ lệ thành công <b className="luna-num font-semibold text-luna-text">{formatRate(k.hammer_rate)}</b>
                </>
              )}
            </p>
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <span className="text-sm text-luna-muted">
                Hiển thị <span className="luna-num text-luna-text">{from} – {to}</span> trong tổng số <span className="luna-num text-luna-text">{info.total_items}</span> phiên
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

      <p className="flex flex-wrap items-start gap-x-3 gap-y-2 text-sm text-luna-body">
        <Icon name="info" className="mt-0.5 text-base text-luna-muted" />
        <span className="min-w-0 flex-1">
          Theo dõi phiên là chỉ đọc: không tạm dừng, không rút bid, không khoá bidder. Khi có sự cố thật, huỷ phiên: Reserve dưới 50 triệu bạn tự quyết, từ 50 triệu gửi Admin duyệt; cọc được hoàn 100%.
        </span>
        <span className="flex gap-2">
          <Link to={STAFF_AUCTION_PATHS.monitor} className={`${auctionGhostButton} border border-white/10 hover:border-luna-primary/40`}>
            <Icon name="visibility" className="text-lg" /> Theo dõi phiên
          </Link>
          <Link
            to={STAFF_AUCTION_PATHS.cancellations}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-luna-danger/40 px-3 text-sm font-semibold text-luna-danger transition-colors hover:bg-luna-danger-fill"
          >
            <Icon name="cancel" className="text-lg" /> Huỷ phiên
          </Link>
        </span>
      </p>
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
      <Link to={staffAuctionMonitorPath(s.live_lot.auction_id)} className={rowLive}>
        <Icon name="sensors" className="text-lg" /> Vào giám sát
      </Link>
    )
  } else if (s.status === 'DRAFT') {
    // Mở đúng bản nháp này (Staff giữ được nhiều bản nháp)
    action = (
      <Link to={staffSessionDraftPath(s.session_id)} className={rowGhost}>
        <Icon name="edit_note" className="text-lg" /> Tiếp tục soạn
      </Link>
    )
  } else if (s.status === 'PREPARING') {
    action = (
      <Link to={staffSessionEditPath(s.session_id)} className={rowGhost}>
        <Icon name="edit_calendar" className="text-lg" /> Cập nhật phiên
      </Link>
    )
  } else {
    action = (
      <button type="button" onClick={onToggle} aria-expanded={expanded} className={`${rowGhost} ${expanded ? 'border-luna-primary/40 text-luna-primary' : ''}`}>
        <Icon name={ended ? 'receipt_long' : 'checklist'} className="text-lg" />
        {ended ? 'Xem kết quả' : 'Kiểm tra lô'}
        <Icon name="expand_more" className={`-mr-1 text-lg transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
    )
  }
  return (
    <tr className={`border-t border-white/5 transition hover:bg-white/[0.02] ${s.status === 'LIVE' ? 'bg-luna-primary/[0.03]' : ''}`}>
      <td className="relative py-4 pl-5 pr-4">
        <p className="line-clamp-2 font-semibold text-luna-text" title={s.name}>
          {s.name}
        </p>
        <p className="mt-1 truncate text-xs text-luna-muted">
          Phụ trách: {s.host_name} · {KIND_LABEL[s.kind]}
        </p>
      </td>
      <td className="px-4 py-4">
        <span className="line-clamp-2 text-sm text-luna-text">{s.category_label}</span>
        <p className={`mt-1 text-xs ${ended ? 'font-semibold text-luna-text' : 'text-luna-muted'}`}>
          <span className="luna-num">{ended && s.lots_sold != null ? `Đã bán ${s.lots_sold}/${s.lot_count} lô` : `${s.lot_count} lô`}</span>
        </p>
      </td>
      <td className="px-4 py-4 text-sm">
        <p className="flex items-center gap-1.5 whitespace-nowrap luna-num text-luna-text">
          <Icon name={ended ? 'task_alt' : s.status === 'LIVE' ? 'play_circle' : 'event'} className={`text-base ${s.status === 'LIVE' ? 'text-luna-primary' : 'text-luna-muted'}`} />
          {hm.format(new Date(s.starts_at))} – {hm.format(new Date(s.ends_at))}
        </p>
        <p className="mt-1 text-xs luna-num text-luna-muted">
          {dmy.format(new Date(s.starts_at))}
          {!sameDay && ` → ${dmy.format(new Date(s.ends_at))}`}
        </p>
      </td>
      <td className="px-4 py-4 text-right">
        <p className={`luna-num text-base font-semibold tracking-tight ${ended ? 'text-luna-primary' : 'text-luna-text'}`}>{formatDong(s.hammer_total ?? s.total_opening)}</p>
        <p
          className={`mt-1 text-xs leading-5 ${s.status === 'LIVE' ? 'text-luna-primary' : 'text-luna-muted'}`}
        >
          {ended ? `Khởi điểm: ${formatDong(s.total_opening)}` : s.ops_note}
        </p>
      </td>
      <td className="px-4 py-4">
        <span className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${st.className}`}>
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
    <tr className="bg-luna-bg/60">
      <td colSpan={6} className="px-5 pb-5 pt-1">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {items.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs font-medium uppercase tracking-wider text-luna-body">{k}</dt>
              <dd className="luna-num mt-1 text-sm font-semibold text-luna-text">{v}</dd>
            </div>
          ))}
        </dl>
      </td>
    </tr>
  )
}
