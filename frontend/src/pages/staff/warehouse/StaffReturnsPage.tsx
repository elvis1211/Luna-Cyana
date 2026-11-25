import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { EvidenceCamera } from '../../../components/staff/warehouse/EvidenceCamera'
import type { EvidenceFile } from '../../../components/staff/warehouse/EvidenceCamera'
import { getErrorMessage } from '../../../services/apiError'
import { warehouseService } from '../../../services/warehouseService'
import type { ReturnCheck, ReturnItem, ReturnListResponse, ReturnReason, ReturnResolution } from '../../../types/warehouse'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const PAGE_SIZE = 5
const POLL_MS = 30_000
const TZ = 'Asia/Ho_Chi_Minh'
const hm = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 })
const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

const card = 'rounded-2xl border border-white/5 bg-luna-surface'
const WARN = 'text-[#f5b94a]'

const REASON: Record<ReturnReason, { label: string; icon: string }> = {
  DAMAGED: { label: 'Hàng lỗi / vỡ nứt', icon: 'broken_image' },
  NOT_AS_DESCRIBED: { label: 'Sai mô tả chi tiết', icon: 'description' },
  LATE_DELIVERY: { label: 'Chậm trễ giao hàng', icon: 'schedule' },
  WRONG_ITEM: { label: 'Giao nhầm hiện vật', icon: 'swap_horiz' },
}

const CHECK: Record<ReturnCheck, { label: string; icon: string; chip: string }> = {
  PENDING: { label: 'Chờ đối chiếu', icon: 'pending', chip: 'border-white/10 bg-luna-card text-luna-text' },
  SUSPECTED: { label: 'Nghi tráo hàng', icon: 'gpp_bad', chip: 'border-luna-danger/40 bg-luna-danger-fill text-luna-danger' },
  MATCHED: { label: 'Đúng hiện vật gốc', icon: 'verified', chip: 'border-luna-success/30 bg-luna-success/10 text-luna-success' },
}

const RESOLUTION: Record<ReturnResolution, { label: string; chip: string }> = {
  RESTOCKED: { label: 'Đã hoàn kho', chip: 'border-luna-success/30 bg-luna-success/10 text-luna-success' },
  RETURNED_TO_SELLER: { label: 'Đã trả người bán', chip: 'border-white/10 bg-luna-card text-luna-text' },
  ESCALATED: { label: 'Đã chuyển cách ly', chip: 'border-luna-danger/40 bg-luna-danger-fill text-luna-danger' },
}

type Tab = 'ALL' | 'AT_HUB' | 'IN_TRANSIT' | 'INSPECTING' | 'COMPLETED'
const TABS: { id: Tab; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'AT_HUB', label: 'Chờ nhập kho' },
  { id: 'IN_TRANSIT', label: 'Đang trung chuyển' },
  { id: 'INSPECTING', label: 'Đang kiểm định' },
  { id: 'COMPLETED', label: 'Đã xử lý xong' },
]
const tabParams = (t: Tab) => (t === 'AT_HUB' || t === 'IN_TRANSIT' ? { stage: 'AWAITING' as const, transit: t } : t === 'ALL' ? {} : { stage: t })
const tabCount = (d: ReturnListResponse, t: Tab) => (t === 'ALL' ? (d.counts.ALL ?? d.counts.AWAITING + d.counts.INSPECTING + d.counts.COMPLETED) : t === 'AT_HUB' || t === 'IN_TRANSIT' ? (d.counts[t] ?? 0) : d.counts[t])
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`
const dm = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hour12: false })

/** Hàng trả về: theo dõi vận đơn hoàn GHN, xác nhận nhận kiện tại kho, quay video bóc hộp, đối chiếu thẻ NFC rồi nghiệm thu hoặc cảnh báo sai lệch. */
export function StaffReturnsPage() {
  const [tab, setTab] = useState<Tab>('AT_HUB')
  const [premiumOnly, setPremiumOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [page, setPage] = useState(1)
  const [tick, setTick] = useState(0)
  const [data, setData] = useState<ReturnListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState('')
  const [selected, setSelected] = useState<ReturnItem | null>(null)
  const [arriving, setArriving] = useState<string | null>(null)
  const workspaceRef = useRef<HTMLElement>(null)

  const requestKey = JSON.stringify([tab, premiumOnly, submitted, page, tick])
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true
    const key = JSON.stringify([tab, premiumOnly, submitted, page, tick])
    warehouseService
      .listReturns({ ...tabParams(tab), premium: premiumOnly || undefined, q: submitted || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setLoadedKey(key))
    return () => {
      active = false
    }
  }, [tab, premiumOnly, submitted, page, tick])

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  function refilter(apply: () => void) {
    apply()
    setPage(1)
  }

  function search(e: FormEvent) {
    e.preventDefault()
    refilter(() => setSubmitted(query.trim()))
  }

  function inspect(item: ReturnItem) {
    setSelected(item)
    setNotice(null)
    requestAnimationFrame(() => workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  async function confirmArrival(item: ReturnItem) {
    setArriving(item.return_id)
    setError(null)
    try {
      const next = await warehouseService.confirmReturnArrival(item.return_id)
      setNotice(`Đã xác nhận nhận "${next.item_name}" tại kho. Kiện chuyển sang bước kiểm định.`)
      setTick((t) => t + 1)
      inspect(next)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setArriving(null)
    }
  }

  const s = data?.summary
  const c = data?.counts

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-luna-primary">Kho & vận hành · Trạm tiếp nhận hoàn trả</p>
          <h1 className="bm-ui-title mt-1 text-[2rem] text-luna-text sm:text-[2.5rem]">Nhận hàng trả về</h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">
            Tiếp nhận, kiểm tra hiện trạng và bóc tách niêm phong các kiện hoàn trả đã được CSKH chấp thuận khiếu nại.
          </p>
        </div>
        {s && (
          <span className={`inline-flex items-center gap-2 self-start rounded-lg border px-3.5 py-2 text-sm font-semibold lg:self-auto ${s.camera_online ? 'border-luna-success/30 bg-luna-success/[0.07] text-luna-success' : 'border-luna-danger/40 bg-luna-danger-fill/60 text-luna-danger'}`}>
            <span aria-hidden className={`size-2 rounded-full ${s.camera_online ? 'bg-luna-success' : 'bg-luna-danger'}`} />
            {s.camera_name}: {s.camera_online ? 'đang hoạt động' : 'mất kết nối'}
          </span>
        )}
      </header>

      <section aria-labelledby="rule-title" className={`${card} flex gap-4 p-5 sm:p-6`}>
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-luna-card text-luna-primary">
          <Icon name="shield" className="text-2xl!" />
        </span>
        <div>
          <h2 id="rule-title" className="text-base font-bold text-luna-primary">Quy chế vận hành kho</h2>
          <p className="mt-1.5 max-w-[85ch] text-sm leading-6 text-luna-body">
            <b className="text-luna-text">"Xác nhận đã nhận hàng"</b> là bước kiểm đếm vật lý độc lập tại kho: <b className="text-luna-danger">không</b> thay đổi trạng thái vận đơn trên hệ thống GHN
            và <b className="text-luna-danger">không</b> tự động hoàn tiền cho người mua hay giải ngân cho người bán. Mọi kiện phải được quay video liên tục từ trước khi rạch tem niêm phong.
          </p>
        </div>
      </section>

      <section aria-label="Tổng quan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Đang vận chuyển về kho" icon="local_shipping" value={c?.IN_TRANSIT} unit="kiện" note="Vận đơn hoàn GHN đang trung chuyển" />
        <Kpi label="Đã tới bưu cục / chờ nhập" icon="inventory_2" value={c?.AT_HUB} unit="kiện" note="Bưu tá đang mang tới cửa kho" tone="cyan" />
        <Kpi label="Đã nhận & kiểm định hôm nay" icon="verified" value={s?.completed_today} unit="kiện" note={s ? `Thời gian kiểm định TB ${decimal.format(s.avg_inspect_minutes)} phút` : ''} />
        <Kpi
          label="Sai lệch niêm phong / hiện trạng"
          icon="warning"
          value={s?.seal_mismatch}
          unit="biên bản"
          note={s ? `Tỷ lệ ${percent.format(s.mismatch_rate)} · khoá hoàn tiền chờ CSKH đối soát` : ''}
          tone="coral"
        />
      </section>

      <div className={`${card} flex flex-col gap-3 p-3 xl:flex-row xl:items-center`}>
        <form role="search" onSubmit={search} className="relative w-full xl:max-w-xs">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (!e.target.value && submitted) refilter(() => setSubmitted(''))
            }}
            maxLength={100}
            aria-label="Tìm kiện hoàn trả"
            placeholder="Tìm hiện vật, người mua, mã vận đơn…"
            className="h-11 w-full rounded-lg border border-white/10 bg-luna-bg pl-9 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
          />
        </form>
        <nav aria-label="Lọc theo bước" className="flex flex-1 flex-wrap gap-1">
          {TABS.map((t) => {
            const active = t.id === tab
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => refilter(() => setTab(t.id))}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition ${
                  active ? 'bg-luna-card text-luna-primary' : 'text-luna-body hover:text-luna-text'
                }`}
              >
                {t.label}
                {data && <span className="rounded-md bg-white/5 px-1.5 text-xs tabular-nums text-luna-body">{tabCount(data, t.id)}</span>}
              </button>
            )
          })}
        </nav>
        <label className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 text-sm text-luna-text">
          <input type="checkbox" checked={premiumOnly} onChange={(e) => refilter(() => setPremiumOnly(e.target.checked))} className="size-4 accent-luna-primary" />
          Chỉ hàng Premium
        </label>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>{error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-luna-success/30 bg-luna-success/[0.07] px-4 py-3 text-sm text-luna-success">
          <span className="flex items-start gap-2">
            <Icon name="check_circle" className="mt-px text-lg!" /> {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Đóng thông báo" className="text-luna-success/70 hover:text-luna-text">
            <Icon name="close" className="text-lg!" />
          </button>
        </div>
      )}

      <section aria-label="Danh sách kiện hoàn trả" className={`flex flex-col gap-4 ${loading ? 'opacity-60' : ''}`}>
        {!data ? (
          !error && <div className={`${card} h-64 animate-pulse`} />
        ) : data.data.length === 0 ? (
          <div className={`${card} flex flex-col items-center gap-2 px-6 py-14 text-center`}>
            <Icon name={submitted ? 'search_off' : 'assignment_return'} className="text-3xl! text-luna-muted" />
            <p className="font-semibold text-luna-text">{submitted ? `Không có kiện nào khớp "${submitted}"` : 'Không có kiện nào ở bước này'}</p>
            <p className="text-sm text-luna-muted">Kiện hoàn mới sẽ hiện ở đây khi khiếu nại được CSKH chấp thuận.</p>
          </div>
        ) : (
          data.data.map((r) => <ReturnCard key={r.return_id} item={r} active={selected?.return_id === r.return_id} busy={arriving === r.return_id} onArrive={confirmArrival} onInspect={inspect} />)
        )}
        {data && data.data.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 text-sm text-luna-muted sm:flex-row">
            <span>
              Hiển thị <b className="text-luna-text">{data.data.length}</b> trên tổng số <b className="text-luna-text">{data.pagination.total_items}</b> kiện
            </span>
            <Pagination page={page} totalPages={data.pagination.total_pages} onChange={setPage} />
          </div>
        )}
      </section>

      <section ref={workspaceRef} aria-label="Khu kiểm định" className="scroll-mt-24">
        {selected ? (
          <Workspace
            key={selected.return_id}
            item={selected}
            onClose={() => setSelected(null)}
            onChanged={(next, message) => {
              setSelected(next.stage === 'INSPECTING' ? next : null)
              setNotice(message)
              setTick((t) => t + 1)
              // Kiểm định xong (kiện rời bước kiểm định): về hàng đợi task của mình
              if (next.stage !== 'INSPECTING') backToMyTasks(message)
            }}
          />
        ) : (
          <div className={`${card} flex items-center gap-4 p-5 text-sm text-luna-muted`}>
            <Icon name="touch_app" className="shrink-0 text-2xl! text-luna-muted" />
            <span>
              Chọn <b className="text-luna-text">Kiểm định</b> ở một kiện đã nhận để mở khung quay video và tiêu chí nghiệm thu.
            </span>
          </div>
        )}
      </section>
    </div>
  )
}

function Kpi({ label, icon, value, unit, note, tone }: { label: string; icon: string; value: number | undefined; unit: string; note: string; tone?: 'cyan' | 'coral' }) {
  const color = tone === 'coral' ? 'text-luna-danger' : tone === 'cyan' ? 'text-luna-primary' : 'text-luna-text'
  return (
    <div className={`${card} flex flex-col gap-3 p-5 ${tone === 'coral' ? 'border-luna-danger/30' : ''}`}>
      <p className="flex items-start justify-between gap-3 text-xs font-semibold uppercase tracking-[0.08em] text-luna-body">
        <span className={tone === 'coral' ? 'text-luna-danger' : ''}>{label}</span>
        <Icon name={icon} className={`text-xl ${color}`} />
      </p>
      <p className="flex items-baseline gap-2">
        <span className={`text-[2.25rem] font-bold leading-none tabular-nums ${color}`}>{value === undefined ? '–' : String(value).padStart(2, '0')}</span>
        <span className="text-sm text-luna-body">{unit}</span>
      </p>
      <p className="text-xs text-luna-muted">{note}</p>
    </div>
  )
}

function Tracker({ item, busy, onArrive }: { item: ReturnItem; busy: boolean; onArrive: (r: ReturnItem) => void }) {
  const atHub = item.transit !== 'IN_TRANSIT'
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-luna-bg p-4">
      <p className="flex items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-mono font-semibold text-luna-text">
          <Icon name="local_shipping" className="text-base! text-luna-primary" />
          <span className="truncate">
            {item.carrier} · {item.tracking_code}
          </span>
        </span>
        {item.insured && <span className="shrink-0 rounded bg-luna-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-luna-primary">Có bảo hiểm</span>}
      </p>
      {item.transit_status && (
        <div className="rounded-lg bg-luna-surface px-3 py-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-luna-text">
            <span aria-hidden className={`size-2 rounded-full ${atHub ? 'bg-luna-primary' : 'bg-luna-muted'}`} />
            {item.transit_status}
          </p>
          {item.transit_detail && <p className="mt-0.5 pl-4 text-xs text-luna-muted">{item.transit_detail}</p>}
        </div>
      )}
      {item.route && (
        <ol className="grid grid-cols-3 gap-1 text-center">
          {item.route.map((p, i) => (
            <li key={p.label} className="relative flex flex-col items-center gap-1">
              {i > 0 && <span aria-hidden className={`absolute right-1/2 top-2 h-px w-full ${p.done ? 'bg-luna-primary/60' : 'bg-white/10'}`} />}
              <span aria-hidden className={`relative grid size-4 place-items-center rounded-full ${p.done ? 'bg-luna-primary text-luna-on-primary' : 'border border-white/20 bg-luna-bg'}`}>
                {p.done && <Icon name="check" className="text-[11px]!" />}
              </span>
              <span className={`text-[11px] font-semibold ${p.done ? 'text-luna-text' : 'text-luna-muted'}`}>{p.label}</span>
              <span className="font-mono text-[10px] text-luna-muted">{p.at && p.done ? dm.format(new Date(p.at)) : '—'}</span>
            </li>
          ))}
        </ol>
      )}
      {atHub ? (
        <button type="button" onClick={() => onArrive(item)} disabled={busy} className="nx-gold inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm disabled:opacity-50">
          <Icon name="inventory" className="text-lg" /> {busy ? 'Đang ghi nhận…' : 'Xác nhận đã nhận hàng'}
        </button>
      ) : (
        <button type="button" disabled className="inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-white/5 px-3 text-sm text-luna-muted">
          <Icon name="schedule" className="text-lg" /> Chưa tới kho (đang vận chuyển)
        </button>
      )}
    </div>
  )
}

function ReturnCard({ item, active, busy, onArrive, onInspect }: { item: ReturnItem; active: boolean; busy: boolean; onArrive: (r: ReturnItem) => void; onInspect: (r: ReturnItem) => void }) {
  const reason = REASON[item.reason]
  return (
    <article className={`${card} relative grid gap-5 overflow-hidden p-5 lg:grid-cols-[minmax(0,1fr)_360px] ${active ? 'border-luna-primary/40' : ''}`}>
      {item.stage === 'AWAITING' && item.transit !== 'IN_TRANSIT' && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-luna-primary" />}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row">
        <div className="relative shrink-0 self-start">
          {item.image_url ? (
            <Photo url={item.image_url} alt="" className="size-28 rounded-xl border border-white/10 object-cover" />
          ) : (
            <span className="grid size-28 place-items-center rounded-xl bg-luna-card text-luna-muted">
              <Icon name="package_2" />
            </span>
          )}
          <span className="absolute bottom-1.5 right-1.5 rounded bg-luna-bg/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-luna-primary">{item.category}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs">
            {item.premium && (
              <span className="inline-flex items-center gap-1 rounded-md border border-luna-primary/30 bg-luna-primary/10 px-2 py-0.5 font-semibold uppercase text-luna-primary">
                <Icon name="workspace_premium" className="text-sm!" /> Hàng Premium do Luna Cyana nhận
              </span>
            )}
            {item.approved_at && <span className="text-luna-muted">CSKH duyệt {dm.format(new Date(item.approved_at))}</span>}
          </p>
          <h3 className="mt-2 text-lg font-bold leading-snug text-luna-text">{item.item_name}</h3>
          <dl className="mt-2 space-y-1 text-sm">
            {item.seller_name && (
              <div className="flex flex-wrap gap-x-1.5">
                <dt className="text-luna-muted">Người bán:</dt>
                <dd className="text-luna-text">{item.seller_name}</dd>
              </div>
            )}
            <div className="flex flex-wrap gap-x-1.5">
              <dt className="text-luna-muted">Người hoàn:</dt>
              <dd className="text-luna-text">
                {item.buyer_name}
                {item.buyer_tier && <span className="text-luna-primary"> ({item.buyer_tier})</span>} · {item.buyer_city}
              </dd>
            </div>
            {item.refund_value !== undefined && (
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <dt className="text-luna-muted">Trị giá hoàn:</dt>
                <dd className="text-lg font-bold text-luna-primary">{vnd(item.refund_value)}</dd>
              </div>
            )}
          </dl>
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-luna-bg px-3 py-2 text-sm">
            <Icon name={reason.icon} className={`mt-0.5 text-base! ${item.reason === 'DAMAGED' ? 'text-luna-danger' : 'text-luna-muted'}`} />
            <span className="min-w-0">
              <span className="font-semibold text-luna-text">{reason.label}:</span> <i className="text-luna-body">“{item.reason_note}”</i>
            </span>
          </p>
        </div>
      </div>
      {item.stage === 'AWAITING' ? (
        <Tracker item={item} busy={busy} onArrive={onArrive} />
      ) : (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-luna-bg p-4">
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 font-mono text-sm text-luna-body">
              <Icon name="local_shipping" className="text-base! text-luna-primary" /> {item.carrier} · {item.tracking_code}
            </p>
            {item.arrived_at && <p className="text-xs text-luna-muted">Nhận tại kho lúc {dm.format(new Date(item.arrived_at))}</p>}
            <CheckCell item={item} />
          </div>
          <RowAction item={item} onInspect={onInspect} />
        </div>
      )}
    </article>
  )
}

function CheckCell({ item }: { item: ReturnItem }) {
  const chip = item.stage === 'COMPLETED' && item.resolution ? RESOLUTION[item.resolution] : CHECK[item.check]
  return (
    <div className="flex flex-col items-start gap-1">
      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold whitespace-nowrap ${chip.chip}`}>
        {'icon' in chip && <Icon name={chip.icon as string} className="text-sm!" />} {chip.label}
      </span>
      <span className="text-xs text-luna-muted">
        {item.check_note}
        {item.stage === 'COMPLETED' && item.completed_at && ` · ${hm.format(new Date(item.completed_at))}`}
      </span>
    </div>
  )
}

function RowAction({ item, onInspect }: { item: ReturnItem; onInspect: (r: ReturnItem) => void }) {
  if (item.stage === 'INSPECTING') {
    return (
      <button type="button" onClick={() => onInspect(item)} className="nx-gold inline-flex min-h-11 items-center justify-center gap-1.5 px-3 text-sm! whitespace-nowrap">
        <Icon name="videocam" className="text-base!" /> Kiểm định
      </button>
    )
  }
  return <span className="text-sm text-luna-muted">Đã xử lý xong</span>
}

/** Khu kiểm định một kiện: khung quay + tiêu chí nghiệm thu */
function Workspace({ item, onClose, onChanged }: { item: ReturnItem; onClose: () => void; onChanged: (next: ReturnItem, message: string) => void }) {
  const [video, setVideo] = useState<EvidenceFile | null>(null)
  const [photos, setPhotos] = useState<EvidenceFile[]>([])
  const [packagingOk, setPackagingOk] = useState(false)
  const [wearOk, setWearOk] = useState(false)
  const [tag, setTag] = useState('')
  const [tagResult, setTagResult] = useState<{ code: string; match: boolean; message: string } | null>(
    item.check === 'SUSPECTED' ? { code: '', match: false, message: item.check_note } : null,
  )
  const [checkingTag, setCheckingTag] = useState(false)
  const [resolution, setResolution] = useState<Exclude<ReturnResolution, 'ESCALATED'>>('RESTOCKED')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flagging, setFlagging] = useState(false)

  // Thu hồi URL xem trước khi đóng khu kiểm định
  const filesRef = useRef<EvidenceFile[]>([])
  useEffect(() => {
    filesRef.current = [...photos, ...(video ? [video] : [])]
  }, [photos, video])
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.url)), [])

  const tagMatched = tagResult?.match === true && tagResult.code === tag.trim().toUpperCase()
  const done = [packagingOk, tagMatched, wearOk].filter(Boolean).length
  const suspected = tagResult?.match === false
  const missing = [
    !video && 'Video bóc hộp',
    !packagingOk && 'Bao bì & niêm phong',
    !tagMatched && 'Thẻ RFID/NFC khớp',
    !wearOk && 'So độ mài mòn với ảnh gốc',
  ].filter(Boolean) as string[]

  async function checkTag(e?: FormEvent) {
    e?.preventDefault()
    const code = tag.trim().toUpperCase()
    if (!code) return
    setCheckingTag(true)
    setError(null)
    try {
      const r = await warehouseService.verifyReturnTag(item.return_id, code)
      setTagResult({ code, ...r })
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setCheckingTag(false)
    }
  }

  async function accept() {
    if (missing.length || !video) return
    setBusy(true)
    setError(null)
    try {
      const next = await warehouseService.completeReturnInspection(item.return_id, {
        resolution,
        packaging_ok: packagingOk,
        tag_code: tag.trim().toUpperCase(),
        wear_matches_original: wearOk,
        note: note.trim(),
        video: video.blob,
        photos: photos.map((p) => p.blob),
      })
      onChanged(next, `Đã lập biên bản nghiệm thu "${next.item_name}" · ${RESOLUTION[next.resolution ?? resolution].label.toLowerCase()}.`)
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold text-luna-text">
          <Icon name="biotech" className="text-2xl! text-luna-primary" /> Kiểm định: {item.item_name}
        </h2>
        <button type="button" onClick={onClose} disabled={busy} className="inline-flex items-center gap-1 text-sm font-semibold text-luna-muted hover:text-luna-text">
          <Icon name="close" className="text-lg!" /> Đóng
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="cam-title" className={`${card} p-5 sm:p-6`}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="cam-title" className="flex items-center gap-2 font-bold text-luna-text">
              <Icon name="360" className="text-xl! text-luna-primary" /> Khung quay bàn kiểm tra
            </h3>
            <span className={`text-sm ${video ? 'text-luna-success' : WARN}`}>{video ? 'Đã có video bóc hộp' : 'Bắt buộc có video trước khi nghiệm thu'}</span>
          </div>
          <EvidenceCamera
            disabled={busy}
            video={video}
            photos={photos}
            onVideo={setVideo}
            onPhoto={(p) => setPhotos((prev) => [...prev, p])}
            onRemovePhoto={(i) =>
              setPhotos((prev) => {
                URL.revokeObjectURL(prev[i].url)
                return prev.filter((_, j) => j !== i)
              })
            }
          />
        </section>

        <section aria-labelledby="criteria-title" className={`${card} flex flex-col gap-4 p-5 sm:p-6`}>
          <div>
            <h3 id="criteria-title" className="flex items-center gap-2 font-bold text-luna-text">
              <Icon name="checklist" className="text-xl! text-luna-primary" /> Tiêu chí nghiệm thu
            </h3>
            <p className="mt-1 text-sm text-luna-muted">Đủ 3 tiêu chí và có video thì mới lập biên bản và giải toả tiền cho người mua hoặc người bán.</p>
          </div>

          <Criterion checked={packagingOk} onChange={setPackagingOk} disabled={busy} title="Bao bì & niêm phong vận chuyển" text="Vỏ thùng nguyên vẹn, tem bưu tá không rách." />

          <div className={`rounded-xl border p-3.5 ${tagMatched ? 'border-luna-success/30 bg-luna-success/[0.05]' : suspected ? 'border-luna-danger/40 bg-luna-danger-fill/30' : 'border-white/5 bg-luna-bg/60'}`}>
            <p className="flex items-center justify-between gap-2 font-semibold text-luna-text">
              Thẻ RFID / NFC chống tráo
              <span className={`text-xs font-bold ${tagMatched ? 'text-luna-success' : suspected ? 'text-luna-danger' : 'text-luna-muted'}`}>
                {tagMatched ? 'Khớp' : suspected ? 'Không khớp' : 'Chưa quét'}
              </span>
            </p>
            <p className="mt-0.5 text-sm text-luna-muted">Quét hoặc nhập mã trên thẻ dán tại xưởng lúc xuất kho.</p>
            <div className="mt-2.5 flex gap-2">
              <input
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void checkTag(e)}
                disabled={busy}
                aria-label="Mã thẻ RFID/NFC"
                placeholder="Quét thẻ…"
                autoComplete="off"
                className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-luna-bg px-3 font-mono text-sm uppercase text-luna-text placeholder:normal-case placeholder:font-sans placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void checkTag()}
                disabled={busy || checkingTag || !tag.trim()}
                className="inline-flex h-10 shrink-0 items-center rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary disabled:opacity-50"
              >
                {checkingTag ? 'Đang so…' : 'Đối chiếu'}
              </button>
            </div>
            {tagResult && (
              <p role="status" className={`mt-2 flex items-start gap-1.5 text-sm ${tagResult.match ? 'text-luna-success' : 'text-luna-danger'}`}>
                <Icon name={tagResult.match ? 'check_circle' : 'gpp_bad'} className="mt-px text-base!" /> {tagResult.message}
              </p>
            )}
          </div>

          <Criterion
            checked={wearOk}
            onChange={setWearOk}
            disabled={busy}
            title="Độ mài mòn & vi khuyết khớp ảnh gốc"
            text="Không có vết xước, nứt hay mẻ mới so với ảnh chụp lúc xuất kho."
          >
            {item.original_images.length > 0 && (
              <span className="mt-2.5 flex gap-2">
                {item.original_images.map((url, i) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" className="block" onClick={(e) => e.stopPropagation()}>
                    <Photo url={url} alt={`Ảnh gốc lúc xuất kho ${i + 1}`} className="size-14 rounded-lg border border-white/10 object-cover" />
                  </a>
                ))}
                <span className="self-end text-xs text-luna-muted">Ảnh gốc lúc xuất kho · chạm để phóng to</span>
              </span>
            )}
          </Criterion>

          <fieldset disabled={busy} className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold text-luna-body">Hướng xử lý sau nghiệm thu</legend>
            {(['RESTOCKED', 'RETURNED_TO_SELLER'] as const).map((value) => (
              <label key={value} className="flex cursor-pointer items-center gap-2.5 text-sm text-luna-text">
                <input type="radio" name="resolution" checked={resolution === value} onChange={() => setResolution(value)} className="size-4 accent-luna-primary" />
                {value === 'RESTOCKED' ? 'Hoàn kho, chờ bán lại' : 'Trả lại người bán'}
              </label>
            ))}
          </fieldset>

          <div>
            <label htmlFor="return-note" className="text-sm font-semibold text-luna-body">
              Ghi chú biên bản
            </label>
            <textarea
              id="return-note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={busy}
              placeholder="Tình trạng thực tế khi bóc hộp…"
              className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-luna-bg px-3 py-2.5 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
            />
          </div>

          <p className="flex items-center justify-between rounded-lg bg-luna-bg/60 px-3.5 py-2.5 text-sm text-luna-muted">
            Tiến độ tiêu chí
            <b className={`tabular-nums ${done === 3 ? 'text-luna-success' : 'text-luna-text'}`}>{done}/3</b>
          </p>

          {error && (
            <p role="alert" className="flex items-start gap-1.5 text-sm text-luna-danger">
              <Icon name="error" className="mt-px text-base!" /> {error}
            </p>
          )}
          {missing.length > 0 && !suspected && <p className="text-sm text-luna-muted">Còn thiếu: {missing.join(', ')}.</p>}

          <button
            type="button"
            onClick={() => void accept()}
            disabled={missing.length > 0 || busy}
            className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-5 text-base! disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="assignment_turned_in" className="text-xl!" /> {busy && !flagging ? 'Đang lập biên bản…' : 'Lập biên bản nghiệm thu'}
          </button>
          <button
            type="button"
            onClick={() => setFlagging(true)}
            disabled={busy}
            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border px-5 font-semibold transition disabled:opacity-50 ${
              suspected ? 'border-luna-danger bg-luna-danger text-luna-on-primary hover:bg-luna-danger/90' : 'border-luna-danger/40 bg-luna-danger-fill/60 text-luna-danger hover:bg-luna-danger-fill'
            }`}
          >
            <Icon name="warning" className="text-xl!" /> Gửi cảnh báo nghi vấn sai lệch
          </button>
        </section>
      </div>

      {flagging && (
        <FlagDialog
          item={item}
          tagCode={tag.trim().toUpperCase() || null}
          video={video?.blob ?? null}
          photos={photos.map((p) => p.blob)}
          onCancel={() => setFlagging(false)}
          onDone={(next) => onChanged(next, `Đã gửi cảnh báo nghi vấn "${next.item_name}" và chuyển hiện vật vào khoang cách ly.`)}
        />
      )}
    </div>
  )
}

function Criterion({
  checked,
  onChange,
  disabled,
  title,
  text,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled: boolean
  title: string
  text: string
  children?: ReactNode
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-luna-primary/60 ${
        checked ? 'border-luna-success/30 bg-luna-success/[0.05]' : 'border-white/5 bg-luna-bg/60 hover:border-white/15'
      }`}
    >
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 shrink-0 accent-luna-primary" />
      <span className="min-w-0">
        <span className="block font-semibold text-luna-text">{title}</span>
        <span className="block text-sm text-luna-muted">{text}</span>
        {children}
      </span>
    </label>
  )
}

function FlagDialog({
  item,
  tagCode,
  video,
  photos,
  onCancel,
  onDone,
}: {
  item: ReturnItem
  tagCode: string | null
  video: Blob | null
  photos: Blob[]
  onCancel: () => void
  onDone: (next: ReturnItem) => void
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!reason.trim()) return setError('Mô tả điểm nghi vấn để bộ phận an ninh và CSKH xử lý.')
    setBusy(true)
    setError(null)
    try {
      onDone(await warehouseService.flagReturnMismatch(item.return_id, { reason: reason.trim(), tag_code: tagCode, video, photos }))
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="flag-title"
        onSubmit={submit}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-luna-danger/20 bg-luna-surface p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="flag-title" className="text-xl font-bold text-luna-text">Cảnh báo nghi vấn sai lệch</h2>
        <p className="mt-1.5 text-sm text-luna-muted">
          "{item.item_name}" sẽ được chuyển vào khoang cách ly, tạm giữ tiền hoàn và báo cho bộ phận an ninh. Bằng chứng gửi kèm: {video ? '1 video' : 'không có video'},{' '}
          {photos.length} ảnh{tagCode ? `, mã thẻ ${tagCode}` : ''}.
        </p>
        <label htmlFor="flag-reason" className="mt-5 block text-sm font-semibold text-luna-text">
          Điểm nghi vấn <span className="text-luna-danger">*</span>
        </label>
        <textarea
          id="flag-reason"
          autoFocus
          rows={4}
          maxLength={500}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            if (error && e.target.value.trim()) setError(null)
          }}
          placeholder="Ví dụ: Vân nứt ở chân đế không có trong ảnh gốc, thẻ NFC bị bóc và dán lại…"
          className="mt-2 w-full resize-y rounded-lg border border-luna-line bg-luna-bg px-4 py-3 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:border-luna-danger focus:outline-none"
        />
        {error && (
          <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-luna-danger">
            <Icon name="error" className="mt-px text-base!" /> {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-3 border-t border-white/5 pt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-11 rounded-lg border border-luna-line bg-luna-card px-5 text-sm font-semibold text-luna-text transition hover:border-luna-primary/50 disabled:opacity-50"
          >
            Huỷ
          </button>
          <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-luna-danger px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-danger/90 disabled:opacity-60">
            {busy ? 'Đang gửi…' : 'Gửi cảnh báo'}
          </button>
        </div>
      </form>
    </div>
  )
}
