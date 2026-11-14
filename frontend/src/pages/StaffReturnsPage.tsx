import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from '../components/common/Icon'
import { Pagination } from '../components/common/Pagination'
import { Photo } from '../components/staff/ReviewGallery'
import { EvidenceCamera } from '../components/warehouse/EvidenceCamera'
import type { EvidenceFile } from '../components/warehouse/EvidenceCamera'
import { getErrorMessage } from '../services/apiError'
import { warehouseService } from '../services/warehouseService'
import type { ReturnCheck, ReturnItem, ReturnListResponse, ReturnReason, ReturnResolution } from '../types/warehouse'

const PAGE_SIZE = 5
const POLL_MS = 30_000
const TZ = 'Asia/Ho_Chi_Minh'
const hm = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 })
const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

const card = 'rounded-2xl border border-white/5 bg-[#061b2a]'
const WARN = 'text-[#f5b94a]'

const REASON: Record<ReturnReason, { label: string; icon: string }> = {
  DAMAGED: { label: 'Hàng lỗi / vỡ nứt', icon: 'broken_image' },
  NOT_AS_DESCRIBED: { label: 'Sai mô tả chi tiết', icon: 'description' },
  LATE_DELIVERY: { label: 'Chậm trễ giao hàng', icon: 'schedule' },
  WRONG_ITEM: { label: 'Giao nhầm hiện vật', icon: 'swap_horiz' },
}

const CHECK: Record<ReturnCheck, { label: string; icon: string; chip: string }> = {
  PENDING: { label: 'Chờ đối chiếu', icon: 'pending', chip: 'border-white/10 bg-[#0a2537] text-stone-200' },
  SUSPECTED: { label: 'Nghi tráo hàng', icon: 'gpp_bad', chip: 'border-red-400/40 bg-red-900 text-red-300' },
  MATCHED: { label: 'Đúng hiện vật gốc', icon: 'verified', chip: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' },
}

const RESOLUTION: Record<ReturnResolution, { label: string; chip: string }> = {
  RESTOCKED: { label: 'Đã hoàn kho', chip: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300' },
  RETURNED_TO_SELLER: { label: 'Đã trả người bán', chip: 'border-white/10 bg-[#0a2537] text-stone-200' },
  ESCALATED: { label: 'Đã chuyển cách ly', chip: 'border-red-400/40 bg-red-900 text-red-300' },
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
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-amber-300">Kho & vận hành · Trạm tiếp nhận hoàn trả</p>
          <h1 className="bm-ui-title mt-1 text-[2rem] text-stone-50 sm:text-[2.5rem]">Nhận hàng trả về</h1>
          <p className="mt-1 max-w-2xl text-base text-stone-300">
            Tiếp nhận, kiểm tra hiện trạng và bóc tách niêm phong các kiện hoàn trả đã được CSKH chấp thuận khiếu nại.
          </p>
        </div>
        {s && (
          <span className={`inline-flex items-center gap-2 self-start rounded-lg border px-3.5 py-2 text-sm font-semibold lg:self-auto ${s.camera_online ? 'border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-300' : 'border-red-400/40 bg-red-900/60 text-red-300'}`}>
            <span aria-hidden className={`size-2 rounded-full ${s.camera_online ? 'bg-emerald-400' : 'bg-red-400'}`} />
            {s.camera_name}: {s.camera_online ? 'đang hoạt động' : 'mất kết nối'}
          </span>
        )}
      </header>

      <section aria-labelledby="rule-title" className={`${card} flex gap-4 p-5 sm:p-6`}>
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#0a2537] text-amber-300">
          <Icon name="shield" className="text-2xl!" />
        </span>
        <div>
          <h2 id="rule-title" className="text-base font-bold text-amber-300">Quy chế vận hành kho</h2>
          <p className="mt-1.5 max-w-[85ch] text-sm leading-6 text-stone-300">
            <b className="text-stone-50">"Xác nhận đã nhận hàng"</b> là bước kiểm đếm vật lý độc lập tại kho: <b className="text-red-300">không</b> thay đổi trạng thái vận đơn trên hệ thống GHN
            và <b className="text-red-300">không</b> tự động hoàn tiền cho người mua hay giải ngân cho người bán. Mọi kiện phải được quay video liên tục từ trước khi rạch tem niêm phong.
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
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-stone-500" />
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
            className="h-11 w-full rounded-lg border border-white/10 bg-[#03111c] pl-9 pr-3 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none"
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
                  active ? 'bg-[#0a2537] text-amber-300' : 'text-stone-300 hover:text-stone-50'
                }`}
              >
                {t.label}
                {data && <span className="rounded-md bg-white/5 px-1.5 text-xs tabular-nums text-stone-300">{tabCount(data, t.id)}</span>}
              </button>
            )
          })}
        </nav>
        <label className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-white/10 px-3 text-sm text-stone-200">
          <input type="checkbox" checked={premiumOnly} onChange={(e) => refilter(() => setPremiumOnly(e.target.checked))} className="size-4 accent-[#74dce5]" />
          Chỉ hàng Premium
        </label>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
          <span>{error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold text-red-200 underline underline-offset-4 hover:text-stone-50">
            Thử lại
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.07] px-4 py-3 text-sm text-emerald-200">
          <span className="flex items-start gap-2">
            <Icon name="check_circle" className="mt-px text-lg!" /> {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Đóng thông báo" className="text-emerald-200/70 hover:text-stone-50">
            <Icon name="close" className="text-lg!" />
          </button>
        </div>
      )}

      <section aria-label="Danh sách kiện hoàn trả" className={`flex flex-col gap-4 ${loading ? 'opacity-60' : ''}`}>
        {!data ? (
          !error && <div className={`${card} h-64 animate-pulse`} />
        ) : data.data.length === 0 ? (
          <div className={`${card} flex flex-col items-center gap-2 px-6 py-14 text-center`}>
            <Icon name={submitted ? 'search_off' : 'assignment_return'} className="text-3xl! text-stone-500" />
            <p className="font-semibold text-stone-100">{submitted ? `Không có kiện nào khớp "${submitted}"` : 'Không có kiện nào ở bước này'}</p>
            <p className="text-sm text-stone-400">Kiện hoàn mới sẽ hiện ở đây khi khiếu nại được CSKH chấp thuận.</p>
          </div>
        ) : (
          data.data.map((r) => <ReturnCard key={r.return_id} item={r} active={selected?.return_id === r.return_id} busy={arriving === r.return_id} onArrive={confirmArrival} onInspect={inspect} />)
        )}
        {data && data.data.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 text-sm text-stone-400 sm:flex-row">
            <span>
              Hiển thị <b className="text-stone-100">{data.data.length}</b> trên tổng số <b className="text-stone-100">{data.pagination.total_items}</b> kiện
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
            }}
          />
        ) : (
          <div className={`${card} flex items-center gap-4 p-5 text-sm text-stone-400`}>
            <Icon name="touch_app" className="shrink-0 text-2xl! text-stone-500" />
            <span>
              Chọn <b className="text-stone-200">Kiểm định</b> ở một kiện đã nhận để mở khung quay video và tiêu chí nghiệm thu.
            </span>
          </div>
        )}
      </section>
    </div>
  )
}

function Kpi({ label, icon, value, unit, note, tone }: { label: string; icon: string; value: number | undefined; unit: string; note: string; tone?: 'cyan' | 'coral' }) {
  const color = tone === 'coral' ? 'text-red-300' : tone === 'cyan' ? 'text-amber-300' : 'text-stone-50'
  return (
    <div className={`${card} flex flex-col gap-3 p-5 ${tone === 'coral' ? 'border-red-400/30' : ''}`}>
      <p className="flex items-start justify-between gap-3 text-xs font-semibold uppercase tracking-[0.08em] text-stone-300">
        <span className={tone === 'coral' ? 'text-red-300' : ''}>{label}</span>
        <Icon name={icon} className={`text-xl ${color}`} />
      </p>
      <p className="flex items-baseline gap-2">
        <span className={`text-[2.25rem] font-bold leading-none tabular-nums ${color}`}>{value === undefined ? '–' : String(value).padStart(2, '0')}</span>
        <span className="text-sm text-stone-300">{unit}</span>
      </p>
      <p className="text-xs text-stone-400">{note}</p>
    </div>
  )
}

function Tracker({ item, busy, onArrive }: { item: ReturnItem; busy: boolean; onArrive: (r: ReturnItem) => void }) {
  const atHub = item.transit !== 'IN_TRANSIT'
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#03111c] p-4">
      <p className="flex items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-mono font-semibold text-stone-100">
          <Icon name="local_shipping" className="text-base! text-amber-300" />
          <span className="truncate">
            {item.carrier} · {item.tracking_code}
          </span>
        </span>
        {item.insured && <span className="shrink-0 rounded bg-amber-300/10 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">Có bảo hiểm</span>}
      </p>
      {item.transit_status && (
        <div className="rounded-lg bg-[#061b2a] px-3 py-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-stone-50">
            <span aria-hidden className={`size-2 rounded-full ${atHub ? 'bg-amber-300' : 'bg-stone-400'}`} />
            {item.transit_status}
          </p>
          {item.transit_detail && <p className="mt-0.5 pl-4 text-xs text-stone-400">{item.transit_detail}</p>}
        </div>
      )}
      {item.route && (
        <ol className="grid grid-cols-3 gap-1 text-center">
          {item.route.map((p, i) => (
            <li key={p.label} className="relative flex flex-col items-center gap-1">
              {i > 0 && <span aria-hidden className={`absolute right-1/2 top-2 h-px w-full ${p.done ? 'bg-amber-300/60' : 'bg-white/10'}`} />}
              <span aria-hidden className={`relative grid size-4 place-items-center rounded-full ${p.done ? 'bg-amber-300 text-amber-950' : 'border border-white/20 bg-[#03111c]'}`}>
                {p.done && <Icon name="check" className="text-[11px]!" />}
              </span>
              <span className={`text-[11px] font-semibold ${p.done ? 'text-stone-200' : 'text-stone-500'}`}>{p.label}</span>
              <span className="font-mono text-[10px] text-stone-500">{p.at && p.done ? dm.format(new Date(p.at)) : '—'}</span>
            </li>
          ))}
        </ol>
      )}
      {atHub ? (
        <button type="button" onClick={() => onArrive(item)} disabled={busy} className="nx-gold inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm disabled:opacity-50">
          <Icon name="inventory" className="text-lg" /> {busy ? 'Đang ghi nhận…' : 'Xác nhận đã nhận hàng'}
        </button>
      ) : (
        <button type="button" disabled className="inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-white/5 px-3 text-sm text-stone-500">
          <Icon name="schedule" className="text-lg" /> Chưa tới kho (đang vận chuyển)
        </button>
      )}
    </div>
  )
}

function ReturnCard({ item, active, busy, onArrive, onInspect }: { item: ReturnItem; active: boolean; busy: boolean; onArrive: (r: ReturnItem) => void; onInspect: (r: ReturnItem) => void }) {
  const reason = REASON[item.reason]
  return (
    <article className={`${card} relative grid gap-5 overflow-hidden p-5 lg:grid-cols-[minmax(0,1fr)_360px] ${active ? 'border-amber-300/40' : ''}`}>
      {item.stage === 'AWAITING' && item.transit !== 'IN_TRANSIT' && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-amber-300" />}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row">
        <div className="relative shrink-0 self-start">
          {item.image_url ? (
            <Photo url={item.image_url} alt="" className="size-28 rounded-xl border border-white/10 object-cover" />
          ) : (
            <span className="grid size-28 place-items-center rounded-xl bg-[#0a2537] text-stone-500">
              <Icon name="package_2" />
            </span>
          )}
          <span className="absolute bottom-1.5 right-1.5 rounded bg-[#03111c]/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">{item.category}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs">
            {item.premium && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 font-semibold uppercase text-amber-300">
                <Icon name="workspace_premium" className="text-sm!" /> Hàng Premium do BLUEMOON nhận
              </span>
            )}
            {item.approved_at && <span className="text-stone-400">CSKH duyệt {dm.format(new Date(item.approved_at))}</span>}
          </p>
          <h3 className="mt-2 text-lg font-bold leading-snug text-stone-50">{item.item_name}</h3>
          <dl className="mt-2 space-y-1 text-sm">
            {item.seller_name && (
              <div className="flex flex-wrap gap-x-1.5">
                <dt className="text-stone-400">Người bán:</dt>
                <dd className="text-stone-100">{item.seller_name}</dd>
              </div>
            )}
            <div className="flex flex-wrap gap-x-1.5">
              <dt className="text-stone-400">Người hoàn:</dt>
              <dd className="text-stone-100">
                {item.buyer_name}
                {item.buyer_tier && <span className="text-amber-300"> ({item.buyer_tier})</span>} · {item.buyer_city}
              </dd>
            </div>
            {item.refund_value !== undefined && (
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <dt className="text-stone-400">Trị giá hoàn:</dt>
                <dd className="text-lg font-bold text-amber-300">{vnd(item.refund_value)}</dd>
              </div>
            )}
          </dl>
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-[#03111c] px-3 py-2 text-sm">
            <Icon name={reason.icon} className={`mt-0.5 text-base! ${item.reason === 'DAMAGED' ? 'text-red-300' : 'text-stone-400'}`} />
            <span className="min-w-0">
              <span className="font-semibold text-stone-100">{reason.label}:</span> <i className="text-stone-300">“{item.reason_note}”</i>
            </span>
          </p>
        </div>
      </div>
      {item.stage === 'AWAITING' ? (
        <Tracker item={item} busy={busy} onArrive={onArrive} />
      ) : (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#03111c] p-4">
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 font-mono text-sm text-stone-300">
              <Icon name="local_shipping" className="text-base! text-amber-300" /> {item.carrier} · {item.tracking_code}
            </p>
            {item.arrived_at && <p className="text-xs text-stone-400">Nhận tại kho lúc {dm.format(new Date(item.arrived_at))}</p>}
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
      <span className="text-xs text-stone-400">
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
  return <span className="text-sm text-stone-500">Đã xử lý xong</span>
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
        <h2 className="flex items-center gap-2 text-xl font-bold text-stone-50">
          <Icon name="biotech" className="text-2xl! text-amber-300" /> Kiểm định: {item.item_name}
        </h2>
        <button type="button" onClick={onClose} disabled={busy} className="inline-flex items-center gap-1 text-sm font-semibold text-stone-400 hover:text-stone-50">
          <Icon name="close" className="text-lg!" /> Đóng
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="cam-title" className={`${card} p-5 sm:p-6`}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="cam-title" className="flex items-center gap-2 font-bold text-stone-50">
              <Icon name="360" className="text-xl! text-amber-300" /> Khung quay bàn kiểm tra
            </h3>
            <span className={`text-sm ${video ? 'text-emerald-300' : WARN}`}>{video ? 'Đã có video bóc hộp' : 'Bắt buộc có video trước khi nghiệm thu'}</span>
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
            <h3 id="criteria-title" className="flex items-center gap-2 font-bold text-stone-50">
              <Icon name="checklist" className="text-xl! text-amber-300" /> Tiêu chí nghiệm thu
            </h3>
            <p className="mt-1 text-sm text-stone-400">Đủ 3 tiêu chí và có video thì mới lập biên bản và giải toả tiền cho người mua hoặc người bán.</p>
          </div>

          <Criterion checked={packagingOk} onChange={setPackagingOk} disabled={busy} title="Bao bì & niêm phong vận chuyển" text="Vỏ thùng nguyên vẹn, tem bưu tá không rách." />

          <div className={`rounded-xl border p-3.5 ${tagMatched ? 'border-emerald-400/30 bg-emerald-400/[0.05]' : suspected ? 'border-red-400/40 bg-red-900/30' : 'border-white/5 bg-[#03111c]/60'}`}>
            <p className="flex items-center justify-between gap-2 font-semibold text-stone-50">
              Thẻ RFID / NFC chống tráo
              <span className={`text-xs font-bold ${tagMatched ? 'text-emerald-300' : suspected ? 'text-red-300' : 'text-stone-500'}`}>
                {tagMatched ? 'Khớp' : suspected ? 'Không khớp' : 'Chưa quét'}
              </span>
            </p>
            <p className="mt-0.5 text-sm text-stone-400">Quét hoặc nhập mã trên thẻ dán tại xưởng lúc xuất kho.</p>
            <div className="mt-2.5 flex gap-2">
              <input
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void checkTag(e)}
                disabled={busy}
                aria-label="Mã thẻ RFID/NFC"
                placeholder="Quét thẻ…"
                autoComplete="off"
                className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#03111c] px-3 font-mono text-sm uppercase text-stone-100 placeholder:normal-case placeholder:font-sans placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void checkTag()}
                disabled={busy || checkingTag || !tag.trim()}
                className="inline-flex h-10 shrink-0 items-center rounded-lg border border-white/10 bg-[#0a2537] px-3 text-sm font-semibold text-stone-100 transition hover:border-amber-300/40 hover:text-amber-300 disabled:opacity-50"
              >
                {checkingTag ? 'Đang so…' : 'Đối chiếu'}
              </button>
            </div>
            {tagResult && (
              <p role="status" className={`mt-2 flex items-start gap-1.5 text-sm ${tagResult.match ? 'text-emerald-300' : 'text-red-300'}`}>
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
                <span className="self-end text-xs text-stone-500">Ảnh gốc lúc xuất kho · chạm để phóng to</span>
              </span>
            )}
          </Criterion>

          <fieldset disabled={busy} className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold text-stone-300">Hướng xử lý sau nghiệm thu</legend>
            {(['RESTOCKED', 'RETURNED_TO_SELLER'] as const).map((value) => (
              <label key={value} className="flex cursor-pointer items-center gap-2.5 text-sm text-stone-200">
                <input type="radio" name="resolution" checked={resolution === value} onChange={() => setResolution(value)} className="size-4 accent-[#74dce5]" />
                {value === 'RESTOCKED' ? 'Hoàn kho, chờ bán lại' : 'Trả lại người bán'}
              </label>
            ))}
          </fieldset>

          <div>
            <label htmlFor="return-note" className="text-sm font-semibold text-stone-300">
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
              className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-[#03111c] px-3 py-2.5 text-sm text-stone-100 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none"
            />
          </div>

          <p className="flex items-center justify-between rounded-lg bg-[#03111c]/60 px-3.5 py-2.5 text-sm text-stone-400">
            Tiến độ tiêu chí
            <b className={`tabular-nums ${done === 3 ? 'text-emerald-300' : 'text-stone-100'}`}>{done}/3</b>
          </p>

          {error && (
            <p role="alert" className="flex items-start gap-1.5 text-sm text-red-400">
              <Icon name="error" className="mt-px text-base!" /> {error}
            </p>
          )}
          {missing.length > 0 && !suspected && <p className="text-sm text-stone-400">Còn thiếu: {missing.join(', ')}.</p>}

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
              suspected ? 'border-red-400 bg-red-400 text-white hover:bg-red-500' : 'border-red-400/40 bg-red-900/60 text-red-300 hover:bg-red-900'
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
      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-amber-300/60 ${
        checked ? 'border-emerald-400/30 bg-emerald-400/[0.05]' : 'border-white/5 bg-[#03111c]/60 hover:border-white/15'
      }`}
    >
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 shrink-0 accent-[#74dce5]" />
      <span className="min-w-0">
        <span className="block font-semibold text-stone-50">{title}</span>
        <span className="block text-sm text-stone-400">{text}</span>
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
        className="w-full max-w-lg rounded-xl border border-red-400/20 bg-[#061b2a] p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="flag-title" className="text-xl font-bold text-stone-50">Cảnh báo nghi vấn sai lệch</h2>
        <p className="mt-1.5 text-sm text-stone-400">
          "{item.item_name}" sẽ được chuyển vào khoang cách ly, tạm giữ tiền hoàn và báo cho bộ phận an ninh. Bằng chứng gửi kèm: {video ? '1 video' : 'không có video'},{' '}
          {photos.length} ảnh{tagCode ? `, mã thẻ ${tagCode}` : ''}.
        </p>
        <label htmlFor="flag-reason" className="mt-5 block text-sm font-semibold text-stone-200">
          Điểm nghi vấn <span className="text-red-400">*</span>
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
          className="mt-2 w-full resize-y rounded-lg border border-stone-700 bg-[#03111c] px-4 py-3 text-sm leading-6 text-stone-100 placeholder:text-stone-500 focus:border-red-400 focus:outline-none"
        />
        {error && (
          <p role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-red-400">
            <Icon name="error" className="mt-px text-base!" /> {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-3 border-t border-white/5 pt-5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-11 rounded-lg border border-stone-700 bg-[#0a2537] px-5 text-sm font-semibold text-stone-100 transition hover:border-amber-300/50 disabled:opacity-50"
          >
            Huỷ
          </button>
          <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-red-400 px-5 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-60">
            {busy ? 'Đang gửi…' : 'Gửi cảnh báo'}
          </button>
        </div>
      </form>
    </div>
  )
}
