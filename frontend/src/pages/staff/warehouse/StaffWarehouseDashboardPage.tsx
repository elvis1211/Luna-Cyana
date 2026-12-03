import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { StaffDashboardHeader, StaffSectionHeading } from '../../../components/staff/common/StaffDashboardUi'
import { WarehouseFlowPanel, WarehouseSidePanel } from '../../../components/staff/warehouse/WarehouseFlowPanel'
import { inventoryAdjustmentService } from '../../../services/inventoryAdjustmentService'
import type { AdjustmentList } from '../../../types/inventoryAdjustment'
import { getErrorMessage } from '../../../services/apiError'
import { warehouseService } from '../../../services/warehouseService'
import type { HandoverRun, InboundListResponse, OutboundListResponse, PendingPackage, ReturnListResponse, WarehouseDashboard } from '../../../types/warehouse'
import { formatCount } from '../../../utils/format'
import { STAFF_WAREHOUSE_PATHS } from '../../../utils/staffPaths'

/** Tự làm mới số liệu kho mỗi 30 giây */
const POLL_MS = 30_000
const PAGE_SIZE = 4

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

const card = 'rounded-luna border border-luna-line bg-luna-elevated/50 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]'
/** Màu cảnh báo (chờ xử lý) — không có trong thang Tailwind đã ghi đè */
const WARN = 'text-[#f5b94a]'

/** Dashboard của Staff nhóm OPERATIONS (số liệu tính từ 0 giờ hôm nay): kiện chờ xử lý và lịch bàn giao vận chuyển. */
export function StaffWarehouseDashboardPage() {
  const [data, setData] = useState<WarehouseDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [tick, setTick] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)
  /** Số liệu của hai màn Nhập kho và Xuất kho, kéo về để thấy ngay trên dashboard (undefined: đang tải, null: lỗi) */
  const [inbound, setInbound] = useState<Pick<InboundListResponse, 'counts' | 'summary'> | null>()
  const [outbound, setOutbound] = useState<Pick<OutboundListResponse, 'counts' | 'summary'> | null>()
  const [returns, setReturns] = useState<Pick<ReturnListResponse, 'counts' | 'summary'> | null>()
  const [adjustments, setAdjustments] = useState<Pick<AdjustmentList, 'summary' | 'l2_threshold'> | null>()

  useEffect(() => {
    let active = true
    warehouseService
      .getWarehouseDashboard({ q: submitted || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [page, submitted, tick])

  // Chỉ cần bộ đếm và phần tóm tắt nên xin 1 dòng; mỗi chặng lỗi riêng, không kéo sập cả bảng
  useEffect(() => {
    let active = true
    void Promise.allSettled([
      warehouseService.listInboundOrders({ page: 1, size: 1 }),
      warehouseService.listOutboundOrders({ page: 1, size: 1 }),
      warehouseService.listReturns({ page: 1, size: 1 }),
      inventoryAdjustmentService.listAdjustments({ page: 1 }),
    ]).then(([inb, outb, ret, adj]) => {
      if (!active) return
      setReturns(ret.status === 'fulfilled' ? ret.value : null)
      setAdjustments(adj.status === 'fulfilled' ? adj.value : null)
      setInbound(inb.status === 'fulfilled' ? inb.value : null)
      setOutbound(outb.status === 'fulfilled' ? outb.value : null)
    })
    return () => {
      active = false
    }
  }, [tick])

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  function search(e: FormEvent) {
    e.preventDefault()
    setPage(1)
    setSubmitted(query.trim())
  }

  /** Súng quét mã vạch gõ như bàn phím: đưa con trỏ vào ô tra cứu để nhận mã quét */
  function focusScanner() {
    searchRef.current?.focus()
    searchRef.current?.select()
  }

  const kpis = data?.kpis
  const totalPages = data ? Math.max(1, Math.ceil(data.pending_total / PAGE_SIZE)) : 1

  return (
    <div className="flex flex-col gap-8">
      <StaffDashboardHeader
        title="Bảng điều khiển kho"
        text="Tổng quan tình trạng tiếp nhận, lưu trữ hiện vật và điều phối vận chuyển trong ngày."
        meta={
          data && (
            <>
              <span className="inline-flex items-center gap-2 font-medium text-luna-primary">
                <span aria-hidden className="size-2 rounded-full bg-luna-primary" />
                {data.shift.warehouse_name} · {data.shift.shift_name}
              </span>
              <span>
                Đồng bộ lúc <time className="luna-num text-luna-text" dateTime={data.shift.synced_at}>{clock.format(new Date(data.shift.synced_at))}</time>
              </span>
            </>
          )
        }
        aside={
          <>
          <button
            type="button"
            onClick={focusScanner}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
          >
            <Icon name="barcode_scanner" className="text-xl!" /> Quét mã vạch
          </button>
          <Link to={STAFF_WAREHOUSE_PATHS.inbound} className="nx-gold inline-flex min-h-11 items-center gap-2 px-5 text-base!">
            <Icon name="add_box" className="text-xl!" /> Tạo phiếu nhập
          </Link>
          </>
        }
      />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu kho. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <div className="flex flex-col gap-4">
        <WarehouseFlowPanel kpis={kpis} inbound={inbound} outbound={outbound} />
        <WarehouseSidePanel returns={returns} adjustments={adjustments} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <section aria-labelledby="pending-title" className={`${card} overflow-hidden`}>
            <div className="flex flex-col gap-4 border-b border-white/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <StaffSectionHeading id="pending-title" title="Kiện hàng cần xử lý ngay" count={data && <>{formatCount(data.pending_total)} kiện</>} />
              <form role="search" onSubmit={search} className="relative w-full sm:max-w-xs">
                <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    if (!e.target.value && submitted) {
                      setPage(1)
                      setSubmitted('')
                    }
                  }}
                  maxLength={100}
                  aria-label="Tra cứu kiện hàng"
                  placeholder="Tra cứu hiện vật, chủ sở hữu…"
                  className="h-10 w-full rounded-lg border border-white/10 bg-luna-bg pl-9 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
                />
              </form>
            </div>

            {!data ? (
              !error && <p className="p-6 text-sm text-luna-muted">Đang tải…</p>
            ) : data.pending.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <Icon name={submitted ? 'search_off' : 'inventory'} className="text-3xl! text-luna-muted" />
                <p className="font-semibold text-luna-text">{submitted ? `Không tìm thấy kiện nào khớp "${submitted}"` : 'Không còn kiện nào cần xử lý'}</p>
                <p className="text-sm text-luna-muted">{submitted ? 'Kiểm tra lại tên hiện vật hoặc quét lại nhãn kiện.' : 'Kiện mới sẽ hiện ở đây khi tới cửa nhập.'}</p>
              </div>
            ) : (
              <table className="w-full table-fixed text-left">
                <thead className="hidden bg-luna-bg/50 text-xs font-semibold tracking-wide text-luna-muted uppercase sm:table-header-group">
                  <tr>
                    <th scope="col" className="w-[62%] px-6 py-3">Hiện vật / Chi tiết</th>
                    <th scope="col" className="px-6 py-3">Đối tác / Chủ sở hữu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.pending.map((pkg) => (
                    <PackageRow key={pkg.package_id} pkg={pkg} />
                  ))}
                </tbody>
              </table>
            )}

            {data && data.pending.length > 0 && (
              <div className="flex items-center justify-between gap-3 border-t border-white/5 px-5 py-3 text-sm text-luna-muted sm:px-6">
                <span className="luna-num">
                  {data.pending.length}/{data.pending_total} kiện
                </span>
                <nav aria-label="Phân trang kiện hàng" className="flex items-center gap-1">
                  <PageButton label="Trang trước" icon="chevron_left" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
                  <span className="luna-num px-1 whitespace-nowrap text-luna-text sm:px-2">
                    Trang {page} / {totalPages}
                  </span>
                  <PageButton label="Trang sau" icon="chevron_right" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} />
                </nav>
              </div>
            )}
          </section>

        <section aria-labelledby="handover-title" className={`${card} p-5 sm:p-6`}>
            <StaffSectionHeading id="handover-title" icon="local_shipping" title="Lịch trình bàn giao" aside={<span className="text-xs font-medium text-luna-body">Hôm nay</span>} />
            {data ? (
              <ol className="relative mt-5 flex flex-col gap-4 before:absolute before:inset-y-3 before:left-[0.4375rem] before:w-px before:bg-white/10">
                {data.handovers.map((run) => (
                  <HandoverItem key={run.run_id} run={run} />
                ))}
              </ol>
            ) : (
              <p className="mt-4 text-sm text-luna-muted">Đang tải…</p>
            )}
            <Link
              to={STAFF_WAREHOUSE_PATHS.outbound}
              className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-lg border border-luna-primary/20 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10"
            >
              Xem toàn bộ lịch trình 7 ngày tới <Icon name="arrow_forward" className="text-lg!" />
            </Link>
          </section>
      </div>
    </div>
  )
}

function PackageRow({ pkg }: { pkg: PendingPackage }) {
  const issue = pkg.priority === 'ISSUE'
  const vip = pkg.priority === 'VIP'
  return (
    <tr className="transition hover:bg-white/[0.02]">
      <td className="px-5 py-4 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="relative shrink-0">
            {pkg.image_url ? (
              <Photo url={pkg.image_url} alt="" className="size-12 rounded-lg border border-white/10 object-cover" />
            ) : (
              <span className="grid size-12 place-items-center rounded-lg bg-luna-card text-luna-muted">
                <Icon name="package_2" />
              </span>
            )}
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-semibold text-luna-text">
              <span className="min-w-0 truncate">{pkg.item_name}</span>
              {vip && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded bg-luna-primary/10 px-1.5 py-0.5 text-[0.6875rem] font-bold text-luna-primary">
                  <Icon name="star" className="text-sm!" /> VIP
                </span>
              )}
            </p>
            <p className={`mt-0.5 flex items-center gap-1 text-sm ${issue ? 'font-semibold text-luna-danger' : 'text-luna-muted'}`}>
              {issue && <Icon name="error" className="text-base!" />}
              <span className="truncate">{pkg.item_detail}</span>
            </p>
            {/* Mobile: cột chủ sở hữu gộp vào dưới hiện vật */}
            <p className="mt-1 truncate text-sm text-luna-body sm:hidden">
              {pkg.owner_name} · <span className={vip ? 'text-luna-primary' : 'text-luna-muted'}>{pkg.owner_note}</span>
            </p>
          </div>
        </div>
      </td>
      <td className="hidden px-6 py-4 sm:table-cell">
        <p className="truncate font-medium text-luna-text">{pkg.owner_name}</p>
        <p className={`mt-0.5 text-sm ${vip ? 'text-luna-primary' : 'text-luna-muted'}`}>{pkg.owner_note}</p>
      </td>
    </tr>
  )
}

function PageButton({ label, icon, disabled, onClick }: { label: string; icon: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-lg text-luna-body transition hover:bg-white/5 hover:text-luna-primary disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-luna-body"
    >
      <Icon name={icon} className="text-xl!" />
    </button>
  )
}

const HANDOVER_STATUS: Record<HandoverRun['status'], { label: string; chip: string; dot: string; noteIcon: string; noteColor: string }> = {
  ARRIVING: {
    label: 'Đang tới',
    chip: 'bg-luna-primary/10 text-luna-primary',
    dot: 'border-luna-primary bg-luna-primary shadow-[0_0_0_4px_rgb(116_220_229/0.18)]',
    noteIcon: 'check_circle',
    noteColor: 'text-luna-success',
  },
  WAITING_OTP: {
    label: 'Chờ OTP',
    chip: 'bg-[#f5b94a]/10 text-[#f5b94a]',
    dot: 'border-[#f5b94a] bg-luna-surface',
    noteIcon: 'schedule',
    noteColor: WARN,
  },
  DONE: {
    label: 'Hoàn tất',
    chip: 'bg-luna-success/10 text-luna-success',
    dot: 'border-luna-line bg-luna-line',
    noteIcon: 'check_circle',
    noteColor: 'text-luna-muted',
  },
}

function HandoverItem({ run }: { run: HandoverRun }) {
  const s = HANDOVER_STATUS[run.status]
  const done = run.status === 'DONE'
  return (
    <li className="relative pl-7">
      <span aria-hidden className={`absolute left-0 top-5 size-[0.9375rem] rounded-full border-2 ${s.dot}`} />
      <div className={`rounded-xl border p-4 ${done ? 'border-white/5 bg-transparent' : 'border-white/5 bg-luna-card/70'}`}>
        <div className="flex items-start justify-between gap-3">
          <p className={`font-semibold ${done ? 'text-luna-muted' : 'text-luna-text'}`}>
            {run.carrier} <span className="tabular-nums text-luna-muted">· {run.time}</span>
          </p>
          <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-bold ${s.chip}`}>{s.label}</span>
        </div>
        <p className="mt-1 text-sm text-luna-muted">{run.detail}</p>
        {!done && (
          <p className="mt-1 text-sm font-semibold text-luna-text">
            {run.package_count} kiện{run.vip && <span className="text-luna-primary"> VIP</span>}
          </p>
        )}
        {run.note && (
          <p className={`mt-3 flex items-start gap-1.5 text-sm ${s.noteColor}`}>
            <Icon name={s.noteIcon} className="mt-0.5 text-base!" />
            {run.note}
          </p>
        )}
      </div>
    </li>
  )
}
