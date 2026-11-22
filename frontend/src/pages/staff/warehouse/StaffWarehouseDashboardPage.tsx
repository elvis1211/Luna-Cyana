import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { getErrorMessage } from '../../../services/apiError'
import { warehouseService } from '../../../services/warehouseService'
import type { HandoverRun, PendingPackage, VaultZone, WarehouseDashboard } from '../../../types/warehouse'
import { formatCount, formatDong } from '../../../utils/format'
import { STAFF_WAREHOUSE_PATHS } from '../../../utils/staffPaths'

/** Tự làm mới số liệu kho mỗi 30 giây */
const POLL_MS = 30_000
const PAGE_SIZE = 4

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const temp = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const card = 'rounded-2xl border border-white/5 bg-luna-surface'
const panelTitle = 'text-xl font-bold text-luna-text'
/** Màu cảnh báo (chờ xử lý) — không có trong thang Tailwind đã ghi đè */
const WARN = 'text-[#f5b94a]'
const WARN_BG = 'bg-[#f5b94a]'

/** Dashboard ca trực của Staff nhóm OPERATIONS: kiện chờ xử lý, lịch bàn giao, môi trường kho. */
export function StaffWarehouseDashboardPage() {
  const [data, setData] = useState<WarehouseDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [tick, setTick] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)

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
  const targetMet = kpis ? kpis.done_today >= kpis.daily_target : false

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Bảng điều khiển kho</h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">
            Tổng quan tình trạng tiếp nhận, lưu trữ hiện vật và điều phối vận chuyển trong ngày.
          </p>
          {data && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-luna-muted">
              <span className="inline-flex items-center gap-2 font-semibold text-luna-primary">
                <span aria-hidden className="size-2 rounded-full bg-luna-primary shadow-[0_0_0_3px_rgb(116_220_229/0.18)]" />
                {data.shift.warehouse_name} · {data.shift.shift_name}
              </span>
              <span>
                Đồng bộ lúc <time className="tabular-nums text-luna-text" dateTime={data.shift.synced_at}>{clock.format(new Date(data.shift.synced_at))}</time>
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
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
        </div>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu kho. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Số liệu ca trực" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          title="Hàng chờ nhập kho"
          icon="move_to_inbox"
          value={kpis?.inbound_waiting}
          unit="kiện"
          note={
            kpis && (
              <>
                <b className="text-luna-text">{kpis.inbound_vip}</b> đơn ký gửi VIP · <b className="text-luna-text">{kpis.inbound_returns}</b> hàng hoàn
              </>
            )
          }
        />
        <Kpi
          title="Đang lưu kho an toàn"
          icon="enhanced_encryption"
          value={kpis?.stored_items}
          unit="hiện vật"
          plainUnit
          note={
            kpis && (
              <>
                Bảo hiểm <b className="tabular-nums text-luna-text">{formatDong(kpis.insured_value)}</b>
              </>
            )
          }
        />
        <Kpi
          title="Chờ bàn giao GHN"
          icon="outbox"
          value={kpis?.outbound_waiting}
          unit="kiện"
          warn
          note={
            kpis && (
              <span className="flex items-start gap-2">
                <span aria-hidden className={`mt-[0.45rem] size-1.5 shrink-0 rounded-full ${WARN_BG}`} />
                {kpis.outbound_note}
              </span>
            )
          }
        />
        <Kpi
          title="Đã hoàn tất hôm nay"
          icon="task_alt"
          value={kpis?.done_today}
          unit="đơn"
          note={
            kpis && (
              <>
                Chỉ tiêu ca trực{' '}
                <b className={targetMet ? 'text-luna-success' : 'text-luna-text'}>
                  {Math.round((kpis.done_today / kpis.daily_target) * 100)}%{targetMet ? ' · Đạt' : ''}
                </b>
              </>
            )
          }
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="pending-title" className={`${card} overflow-hidden`}>
            <div className="flex flex-col gap-4 border-b border-white/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-center gap-3">
                <span aria-hidden className="h-7 w-1.5 rounded-full bg-luna-primary" />
                <h2 id="pending-title" className={panelTitle}>Kiện hàng cần xử lý ngay</h2>
                {data && (
                  <span className="rounded-full bg-luna-primary/10 px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-luna-primary">
                    {data.pending_total} kiện
                  </span>
                )}
              </div>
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
                <span>
                  {data.pending.length}/{data.pending_total} kiện
                </span>
                <nav aria-label="Phân trang kiện hàng" className="flex items-center gap-1">
                  <PageButton label="Trang trước" icon="chevron_left" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
                  <span className="px-1 whitespace-nowrap tabular-nums text-luna-text sm:px-2">
                    Trang {page} / {totalPages}
                  </span>
                  <PageButton label="Trang sau" icon="chevron_right" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} />
                </nav>
              </div>
            )}
          </section>

          {data && (
            <section aria-label="Thiết bị quét RFID" className={`${card} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6`}>
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-luna-card text-luna-primary">
                <Icon name="contactless" className="text-2xl!" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold text-luna-text">Chế độ kiểm kho nhanh (RFID)</h2>
                <p className="text-sm text-luna-body">
                  Đã kết nối thiết bị quét không dây {data.rfid.device} tại {data.rfid.gate}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-2 self-start rounded-lg border px-3 py-1.5 text-sm font-semibold sm:self-auto ${
                  data.rfid.ready ? 'border-luna-success/30 bg-luna-success/10 text-luna-success' : 'border-luna-danger/40 text-luna-danger'
                }`}
              >
                <Icon name={data.rfid.battery > 20 ? 'battery_5_bar' : 'battery_alert'} className="text-lg!" />
                Pin {data.rfid.battery}% · {data.rfid.ready ? 'Sẵn sàng' : 'Mất kết nối'}
              </span>
            </section>
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-1">
          <section aria-labelledby="handover-title" className={`${card} p-5 sm:p-6`}>
            <div className="flex items-center justify-between gap-3">
              <h2 id="handover-title" className={`${panelTitle} flex items-center gap-2`}>
                <Icon name="local_shipping" className="text-2xl! text-luna-primary" /> Lịch trình bàn giao
              </h2>
              <span className="text-xs font-semibold text-luna-muted">Hôm nay</span>
            </div>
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

          {data && <VaultPanel zones={data.vault.zones} gasOk={data.vault.inert_gas_ok} gasStability={data.vault.inert_gas_stability} />}
        </div>
      </div>
    </div>
  )
}

function Kpi({
  title,
  icon,
  value,
  unit,
  note,
  warn = false,
  plainUnit = false,
}: {
  title: string
  icon: string
  value: number | undefined
  unit: string
  note: ReactNode
  warn?: boolean
  plainUnit?: boolean
}) {
  return (
    <div className={`${card} flex flex-col p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-luna-body">{title}</p>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-luna-card text-luna-primary">
          <Icon name={icon} className="text-xl!" />
        </span>
      </div>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="text-4xl font-bold tabular-nums text-luna-text">{value == null ? '–' : formatCount(value)}</span>
        <span className={`text-lg font-semibold ${warn ? WARN : plainUnit ? 'text-luna-text' : 'text-luna-primary'}`}>{unit}</span>
      </p>
      <p className="mt-4 border-t border-white/5 pt-3 text-sm leading-6 text-luna-muted">{note ?? ' '}</p>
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

function VaultPanel({ zones, gasOk, gasStability }: { zones: VaultZone[]; gasOk: boolean; gasStability: number }) {
  const allOk = zones.every((z) => z.temperature >= z.target_min && z.temperature <= z.target_max)
  return (
    <section aria-labelledby="vault-title" className={`${card} p-5 sm:p-6`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="vault-title" className={`${panelTitle} flex items-center gap-2`}>
          <Icon name="thermostat" className="text-2xl! text-luna-primary" /> Môi trường kho bảo mật
        </h2>
        <span
          className={`shrink-0 rounded px-2 py-0.5 text-xs font-bold ${allOk ? 'bg-luna-success/10 text-luna-success' : 'bg-luna-danger-fill text-luna-danger'}`}
        >
          {allOk ? 'Đạt chuẩn' : 'Lệch chuẩn'}
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {zones.map((z) => {
          const ok = z.temperature >= z.target_min && z.temperature <= z.target_max
          return (
            <div key={z.zone_id} className="rounded-xl border border-white/5 bg-luna-bg/60 p-4">
              <p className="flex items-start justify-between gap-2 text-sm font-semibold text-luna-body">
                {z.name}
                <Icon name={z.icon} className="text-lg! text-luna-muted" />
              </p>
              <p className={`mt-2 text-2xl font-bold tabular-nums ${ok ? 'text-luna-text' : 'text-luna-danger'}`}>{temp.format(z.temperature)}°C</p>
              <p className="text-xs tabular-nums text-luna-muted">
                Chuẩn {z.target_min}–{z.target_max}°C
              </p>
              <div className="mt-3 flex items-center justify-between text-xs text-luna-muted">
                <span>Độ ẩm</span>
                <b className="tabular-nums text-luna-success">{z.humidity}%</b>
              </div>
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5"
                role="meter"
                aria-label={`Độ ẩm ${z.name}`}
                aria-valuenow={z.humidity}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="h-full rounded-full bg-luna-success" style={{ width: `${z.humidity}%` }} />
              </div>
            </div>
          )
        })}
      </div>
      <p className={`mt-3 flex items-center gap-2 rounded-lg bg-luna-bg/60 px-4 py-3 text-sm ${gasOk ? 'text-luna-body' : 'text-luna-danger'}`}>
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${gasOk ? 'bg-luna-success' : 'bg-luna-danger'}`} />
        Hệ thống khí trơ N₂: {gasOk ? 'ổn định' : 'cần kiểm tra'} ({temp.format(gasStability)}%)
      </p>
    </section>
  )
}
