import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { getErrorMessage } from '../../../services/apiError'
import { warehouseService } from '../../../services/warehouseService'
import { useAuth } from '../../../state/authStore'
import type { OutboundCarrier, OutboundListResponse, OutboundOrder, OutboundStatus, OutboundTruck } from '../../../types/warehouse'
import { formatDong } from '../../../utils/format'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const PAGE_SIZE = 6
const POLL_MS = 30_000
const TZ = 'Asia/Ho_Chi_Minh'

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const hm = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const fullDate = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' })

const CARRIER: Record<OutboundCarrier, { label: string; icon: string; short: string }> = {
  GHN: { label: 'GHN Express', icon: 'local_shipping', short: 'GHN' },
  BLUEMOON_SECURE: { label: 'Luna Cyana Secure', icon: 'shield_lock', short: 'Luna Cyana' },
}

const STATUS_OPTIONS: { value: OutboundStatus | ''; label: string; countKey: OutboundStatus | 'ALL' }[] = [
  { value: 'READY', label: 'Chờ bàn giao', countKey: 'READY' },
  { value: 'PACKING', label: 'Đang đóng gói', countKey: 'PACKING' },
  { value: 'HANDED_OVER', label: 'Đã bàn giao', countKey: 'HANDED_OVER' },
  { value: '', label: 'Mọi trạng thái', countKey: 'ALL' },
]

const card = 'rounded-2xl border border-white/5 bg-luna-surface'
const fieldBase = 'h-11 rounded-lg border border-white/10 bg-luna-bg text-sm text-luna-text transition focus:border-luna-primary/60 focus:outline-none'
const secondaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary disabled:cursor-not-allowed disabled:opacity-50'
const WARN = 'text-[#f5b94a]'

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Mở biên bản/manifest dạng trang in (người dùng chọn "Lưu thành PDF" trong hộp thoại in). */
function openManifest(title: string, orders: OutboundOrder[], staffName: string) {
  const win = window.open('', '_blank', 'width=960,height=720')
  if (!win) return false
  const total = orders.reduce((sum, o) => sum + o.insured_value, 0)
  const rows = orders
    .map(
      (o, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(o.item_name)}</td><td>${escapeHtml(o.recipient_name)}<br><small>${escapeHtml(o.recipient_address)}</small></td>
      <td>${escapeHtml(CARRIER[o.carrier].label)}</td><td class="mono">${escapeHtml(o.seal_code ?? 'Chưa niêm phong')}</td><td class="num">${escapeHtml(formatDong(o.insured_value))}</td></tr>`,
    )
    .join('')
  win.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>body{font:13px/1.5 system-ui,sans-serif;color:#111;margin:32px}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#444}
    table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:6px 8px;text-align:left;vertical-align:top}th{background:#eef5f6}
    .num{text-align:right;white-space:nowrap}.mono{font-family:ui-monospace,monospace}tfoot td{font-weight:700}
    .sign{display:flex;justify-content:space-between;margin-top:48px}.sign div{width:40%;text-align:center}</style></head><body>
    <h1>${escapeHtml(title)}</h1><p>Luna Cyana · Lập lúc ${escapeHtml(fullDate.format(new Date()))} · Nhân viên kho: ${escapeHtml(staffName)} · ${orders.length} kiện</p>
    <table><thead><tr><th>#</th><th>Hiện vật</th><th>Người nhận</th><th>Đơn vị vận chuyển</th><th>Số seal</th><th class="num">Giá trị bảo hiểm</th></tr></thead>
    <tbody>${rows}</tbody><tfoot><tr><td colspan="5">Tổng giá trị bảo hiểm</td><td class="num">${escapeHtml(formatDong(total))}</td></tr></tfoot></table>
    <div class="sign"><div>Nhân viên kho<br><br><br>${escapeHtml(staffName)}</div><div>Đại diện đơn vị vận chuyển<br><br><br>(Ký, ghi rõ họ tên)</div></div>
    </body></html>`)
  win.document.close()
  win.focus()
  win.print()
  return true
}

/** Xuất kho & Bàn giao: chọn kiện đã niêm phong, đối chiếu seal và ký biên bản bàn giao cho đơn vị vận chuyển (OUTBOUND.DISPATCH). */
export function StaffOutboundPage() {
  const { user } = useAuth()
  const staffName = user?.full_name || user?.user_name || 'Nhân viên kho'
  const [status, setStatus] = useState<OutboundStatus | ''>('READY')
  const [carrier, setCarrier] = useState<OutboundCarrier | ''>('')
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [page, setPage] = useState(1)
  const [tick, setTick] = useState(0)
  const [data, setData] = useState<OutboundListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState('')
  /** Kiện đã chọn, giữ qua các trang để ký một biên bản cho cả lô */
  const [selected, setSelected] = useState<Map<string, OutboundOrder>>(new Map())
  const [confirming, setConfirming] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const requestKey = JSON.stringify([status, carrier, submitted, page, tick])
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true
    const key = JSON.stringify([status, carrier, submitted, page, tick])
    warehouseService
      .listOutboundOrders({ status: status || undefined, carrier: carrier || undefined, q: submitted || undefined, page, size: PAGE_SIZE })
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
  }, [status, carrier, submitted, page, tick])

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

  /** Súng quét gõ số seal như bàn phím: đưa con trỏ vào ô tìm kiếm */
  function focusScanner() {
    searchRef.current?.focus()
    searchRef.current?.select()
  }

  const selectable = (o: OutboundOrder) => o.status === 'READY' && o.seal_verified
  const pageSelectable = data?.data.filter(selectable) ?? []
  const allOnPage = pageSelectable.length > 0 && pageSelectable.every((o) => selected.has(o.order_id))
  const someOnPage = pageSelectable.some((o) => selected.has(o.order_id))

  // GHN demo giao thành công một kiện: báo lại và tải lại danh sách
  function delivered(orderId: string) {
    setNotice(`Đã ghi nhận GHN giao thành công kiện ${orderId}.`)
    setTick((t) => t + 1)
  }

  function toggle(o: OutboundOrder) {
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(o.order_id)) next.delete(o.order_id)
      else next.set(o.order_id, o)
      return next
    })
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Map(prev)
      pageSelectable.forEach((o) => (allOnPage ? next.delete(o.order_id) : next.set(o.order_id, o)))
      return next
    })
  }

  const chosen = [...selected.values()]
  const chosenTotal = chosen.reduce((sum, o) => sum + o.insured_value, 0)
  const chosenCarriers = [...new Set(chosen.map((o) => CARRIER[o.carrier].label))]

  async function printReadyManifest() {
    try {
      const all = await warehouseService.listOutboundOrders({ status: 'READY', carrier: carrier || undefined, page: 1, size: 500 })
      if (!all.data.length) return setNotice('Không có kiện nào đang chờ bàn giao để in manifest.')
      if (!openManifest('Manifest kiện chờ bàn giao', all.data, staffName)) setNotice('Trình duyệt đã chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.')
    } catch (cause) {
      setError(getErrorMessage(cause))
    }
  }

  function previewHandover() {
    if (!openManifest(`Biên bản bàn giao · ${chosenCarriers.join(', ')}`, chosen, staffName)) {
      setNotice('Trình duyệt đã chặn cửa sổ in. Hãy cho phép cửa sổ bật lên rồi thử lại.')
    }
  }

  const s = data?.summary
  const ghnTruck = s?.trucks.find((t) => t.carrier === 'GHN') ?? s?.trucks[0]

  return (
    <div className="flex flex-col gap-6 pb-2">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Xuất kho & Bàn giao vận chuyển</h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">
            Đóng gói niêm phong và bàn giao các sản phẩm đấu giá thành công cho đơn vị vận chuyển.
          </p>
          {s && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-luna-muted">
              <span className="inline-flex items-center gap-2 font-semibold text-luna-primary">
                <span aria-hidden className="size-2 rounded-full bg-luna-primary shadow-[0_0_0_3px_rgb(116_220_229/0.18)]" />
                {s.warehouse_name} · {s.line_name}
              </span>
              <span className={s.carrier_connected ? 'text-luna-success' : 'text-luna-danger'}>
                {s.carrier_connected ? 'Đã kết nối GHN' : 'Mất kết nối GHN'}
              </span>
              <span>
                Cập nhật lúc <time className="tabular-nums text-luna-text" dateTime={s.synced_at}>{clock.format(new Date(s.synced_at))}</time>
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={focusScanner} className={secondaryBtn}>
            <Icon name="barcode_scanner" className="text-xl!" /> Quét seal
          </button>
          <button type="button" onClick={() => void printReadyManifest()} className={secondaryBtn}>
            <Icon name="print" className="text-xl!" /> In manifest hàng loạt
          </button>
        </div>
      </header>

      <section aria-label="Tình trạng xuất kho" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard icon="inventory_2" title="Đã niêm phong, chờ bàn giao" value={s?.ready_count} unit="kiện hàng">
          {s && (
            <span className={s.seal_ok_percent === 100 ? 'text-luna-success' : WARN}>
              <Icon name="verified" className="mr-1 align-[-3px] text-base!" />
              {s.seal_ok_percent}% seal đã đối chiếu
            </span>
          )}
        </StatCard>
        <StatCard icon="pending_actions" title="Đang đóng gói & kẹp chì" value={s?.packing_count} unit="kiện tiếp theo">
          {s && 'Chưa chọn bàn giao được cho tới khi niêm phong xong'}
        </StatCard>
        <TruckCard truck={ghnTruck} />
      </section>

      <section aria-label="Bộ lọc" className={`${card} flex flex-col gap-3 p-4 lg:flex-row lg:items-center`}>
        <form role="search" onSubmit={search} className="relative min-w-0 flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (!e.target.value && submitted) refilter(() => setSubmitted(''))
            }}
            maxLength={100}
            aria-label="Tìm kiện xuất kho"
            placeholder="Tìm theo hiện vật, người nhận, địa chỉ hoặc số seal…"
            className={`${fieldBase} w-full pl-9 pr-3 placeholder:text-luna-muted`}
          />
        </form>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:flex [&>label:first-child]:col-span-2">
          <Select label="Đơn vị vận chuyển" icon="local_shipping" value={carrier} onChange={(v) => refilter(() => setCarrier(v as OutboundCarrier | ''))}>
            <option value="">Mọi đơn vị</option>
            <option value="GHN">GHN Express</option>
            <option value="BLUEMOON_SECURE">Luna Cyana Secure</option>
          </Select>
          <Select label="Trạng thái" icon="filter_list" value={status} onChange={(v) => refilter(() => setStatus(v as OutboundStatus | ''))}>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.countKey} value={o.value}>
                {o.label}
                {data ? ` (${data.counts[o.countKey]})` : ''}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            aria-label="Tải lại danh sách"
            title="Tải lại danh sách"
            className="grid size-11 place-items-center rounded-lg border border-white/10 bg-luna-bg text-luna-body transition hover:border-luna-primary/40 hover:text-luna-primary"
          >
            <Icon name="refresh" className={`text-xl! ${loading && data ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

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

      <section aria-label="Danh sách kiện xuất kho" className={`${card} overflow-hidden`}>
        {!data ? (
          !error && <p className="p-6 text-sm text-luna-muted">Đang tải…</p>
        ) : data.data.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <Icon name={submitted ? 'search_off' : 'inventory'} className="text-3xl! text-luna-muted" />
            <p className="font-semibold text-luna-text">{submitted ? `Không có kiện nào khớp "${submitted}"` : 'Không có kiện nào ở trạng thái này'}</p>
            <p className="text-sm text-luna-muted">{submitted ? 'Quét lại seal hoặc kiểm tra tên người nhận.' : 'Đổi trạng thái hoặc đơn vị vận chuyển để xem các kiện khác.'}</p>
          </div>
        ) : (
          <>
            <table className={`hidden w-full table-fixed text-left lg:table ${loading ? 'opacity-60' : ''}`}>
              <thead className="bg-luna-bg/50 text-xs font-semibold tracking-wide text-luna-muted uppercase">
                <tr>
                  <th scope="col" className="w-14 py-3 pl-5">
                    <Checkbox
                      label="Chọn tất cả kiện chờ bàn giao trên trang này"
                      checked={allOnPage}
                      indeterminate={someOnPage && !allOnPage}
                      disabled={pageSelectable.length === 0}
                      onChange={togglePage}
                    />
                  </th>
                  <th scope="col" className="w-[24%] px-3 py-3">Hiện vật</th>
                  <th scope="col" className="w-[24%] px-3 py-3">Người nhận & Địa chỉ</th>
                  <th scope="col" className="w-[16%] px-3 py-3 text-right">Giá trị bảo hiểm</th>
                  <th scope="col" className="w-[15%] px-3 py-3">Vận chuyển</th>
                  <th scope="col" className="px-5 py-3">Seal niêm phong</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.data.map((o) => (
                  <OutboundRow key={o.order_id} order={o} checked={selected.has(o.order_id)} selectable={selectable(o)} onToggle={() => toggle(o)} onDelivered={delivered} />
                ))}
              </tbody>
            </table>
            <ul className={`divide-y divide-white/5 lg:hidden ${loading ? 'opacity-60' : ''}`}>
              {data.data.map((o) => (
                <OutboundCard key={o.order_id} order={o} checked={selected.has(o.order_id)} selectable={selectable(o)} onToggle={() => toggle(o)} onDelivered={delivered} />
              ))}
            </ul>
          </>
        )}
        {data && data.data.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-white/5 px-5 py-4 text-sm text-luna-muted sm:flex-row">
            <span>
              Hiển thị <b className="text-luna-text">{data.data.length}</b> trên tổng số <b className="text-luna-text">{data.pagination.total_items}</b> kiện
            </span>
            <Pagination page={page} totalPages={data.pagination.total_pages} onChange={setPage} />
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="rule-title" className={`${card} flex gap-4 p-5 sm:p-6`}>
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-luna-card text-luna-primary">
            <Icon name="policy" className="text-2xl!" />
          </span>
          <div>
            <h2 id="rule-title" className="text-lg font-bold text-luna-text">Quy chuẩn bàn giao tài sản đấu giá</h2>
            <p className="mt-1.5 max-w-[70ch] text-sm leading-6 text-luna-body">
              Kiểm tra độ nguyên vẹn của dải keo nhiệt hologram và số seal trên kẹp chì trước khi tài xế ký nhận biên bản. Seal có dấu hiệu rách hoặc
              méo: dừng xuất kiện đó, không chọn vào lô và báo ngay cho trưởng ca.
            </p>
          </div>
        </section>
        <section aria-label="Người ký biên bản" className={`${card} p-5 sm:p-6`}>
          <p className="text-sm font-semibold text-luna-muted">Người ký biên bản bàn giao</p>
          <div className="mt-3 flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-luna-primary/15 font-bold text-luna-primary">
              {staffName
                .split(' ')
                .slice(-2)
                .map((w) => w[0])
                .join('')
                .toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold text-luna-text">{staffName}</p>
              <p className="text-sm text-luna-muted">Chuyên viên Kho & Logistics</p>
            </div>
          </div>
          <p className="mt-3 flex items-center gap-2 text-sm text-luna-success">
            <Icon name="verified_user" className="text-lg!" /> Chữ ký số hợp lệ
          </p>
        </section>
      </div>

      {chosen.length > 0 && (
        <div className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-2xl border border-luna-primary/25 bg-luna-card/95 p-4 shadow-[0_18px_40px_rgb(1_10_17/0.6)] backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-luna-primary/15 text-luna-primary">
              <Icon name="fact_check" className="text-xl!" />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-luna-text">
                Đã chọn {chosen.length} kiện · <span className="tabular-nums">{formatDong(chosenTotal)}</span>
              </p>
              <p className="truncate text-sm text-luna-body">Biên bản bàn giao cho {chosenCarriers.join(' và ')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:flex-nowrap">
            <button type="button" onClick={() => setSelected(new Map())} className="min-h-11 px-3 text-sm font-semibold text-luna-body hover:text-luna-text">
              Bỏ chọn
            </button>
            <button type="button" onClick={previewHandover} className={secondaryBtn}>
              <Icon name="picture_as_pdf" className="text-lg!" /> Xem trước biên bản
            </button>
            <button type="button" onClick={() => setConfirming(true)} className="nx-gold inline-flex min-h-11 flex-1 items-center justify-center gap-2 px-5 sm:flex-none">
              <Icon name="approval_delegation" className="text-lg!" /> Xác nhận bàn giao
            </button>
          </div>
        </div>
      )}

      {confirming && (
        <HandoverDialog
          orders={chosen}
          total={chosenTotal}
          onCancel={() => setConfirming(false)}
          onDone={(count) => {
            setConfirming(false)
            setSelected(new Map())
            setNotice(`Đã ký biên bản bàn giao ${count} kiện. Kiện đã chuyển sang trạng thái "Đã bàn giao".`)
            setTick((t) => t + 1)
            backToMyTasks(`Đã bàn giao ${count} kiện cho GHN.`)
          }}
        />
      )}
    </div>
  )
}

function StatCard({ icon, title, value, unit, children }: { icon: string; title: string; value: number | undefined; unit: string; children: ReactNode }) {
  return (
    <div className={`${card} flex flex-col p-5`}>
      <p className="flex items-center gap-2.5 text-sm font-semibold text-luna-body">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-luna-card text-luna-primary">
          <Icon name={icon} className="text-xl!" />
        </span>
        {title}
      </p>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="text-4xl font-bold tabular-nums text-luna-text">{value ?? '–'}</span>
        <span className="text-base text-luna-body">{unit}</span>
      </p>
      <p className="mt-2 text-sm text-luna-muted">{children}</p>
    </div>
  )
}

function TruckCard({ truck }: { truck: OutboundTruck | undefined }) {
  const soon = truck != null && truck.eta_minutes <= 15
  return (
    <div className={`flex flex-col rounded-2xl border p-5 ${soon ? 'border-luna-danger/30 bg-[linear-gradient(135deg,rgb(255_108_108/0.08),transparent_60%),#061b2a]' : 'border-white/5 bg-luna-surface'}`}>
      <p className="flex items-center gap-2.5 text-sm font-semibold text-luna-body">
        <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${soon ? 'bg-luna-danger/15 text-luna-danger' : 'bg-luna-card text-luna-primary'}`}>
          <Icon name="local_shipping" className="text-xl!" />
        </span>
        Xe {truck ? CARRIER[truck.carrier].label : 'vận chuyển'} sắp đến
      </p>
      {truck ? (
        <>
          <p className="mt-4 flex items-baseline gap-2">
            <span className={`text-4xl font-bold tabular-nums ${soon ? 'text-luna-danger' : 'text-luna-text'}`}>{truck.eta_minutes}</span>
            <span className="text-base text-luna-body">phút nữa</span>
          </p>
          <p className="mt-2 text-sm text-luna-muted">
            Biển số <b className="tabular-nums text-luna-text">{truck.plate}</b> · Tài xế <b className="text-luna-text">{truck.driver}</b>
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm text-luna-muted">Chưa có xe nào được điều tới.</p>
      )}
    </div>
  )
}

function Select({ label, icon, value, onChange, children }: { label: string; icon: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="relative min-w-0 sm:w-52">
      <span className="sr-only">{label}</span>
      <Icon name={icon} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title={label}
        className={`${fieldBase} w-full appearance-none pl-9 pr-8 [&>option]:bg-luna-surface`}
      >
        {children}
      </select>
      <Icon name="expand_more" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
    </label>
  )
}

function Checkbox({
  label,
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
}: {
  label: string
  checked: boolean
  indeterminate?: boolean
  disabled?: boolean
  onChange: () => void
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = indeterminate
      }}
      onChange={onChange}
      className="size-5 cursor-pointer rounded accent-luna-primary disabled:cursor-not-allowed disabled:opacity-30"
    />
  )
}

interface RowProps {
  order: OutboundOrder
  checked: boolean
  selectable: boolean
  onToggle: () => void
  /** Sau khi ghi nhận GHN giao thành công: tải lại danh sách */
  onDelivered: (orderId: string) => void
}

/** Lý do không chọn được kiện (hiện thay cho ô chọn) */
function lockedReason(o: OutboundOrder) {
  if (o.status === 'HANDED_OVER') return 'Đã bàn giao'
  if (o.status === 'PACKING') return 'Đang đóng gói'
  return 'Seal chưa đối chiếu'
}

/**
 * GHN demo (chưa có webhook GHN): Operations ghi nhận GHN đã giao thành công kiện đã bàn giao. Đơn đấu giá chuyển "Đã giao",
 * từ đó người thắng gửi được yêu cầu trả hàng và Finance tính 7 ngày giữ tiền.
 */
function DeliveredAction({ order, onDelivered }: { order: OutboundOrder; onDelivered: (orderId: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (order.status !== 'HANDED_OVER') return null
  if (order.delivered) {
    return (
      <p className="mt-1 flex items-center gap-1 text-xs text-luna-success">
        <Icon name="task_alt" className="text-sm!" />GHN đã giao{order.delivered_at ? ` lúc ${hm.format(new Date(order.delivered_at))}` : ''}
      </p>
    )
  }
  async function deliver() {
    setBusy(true)
    setError(null)
    try {
      await warehouseService.ghnDemoDelivered(order.order_id)
      onDelivered(order.order_id)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => void deliver()}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-luna-primary/40 px-2.5 text-xs font-semibold text-luna-primary transition hover:bg-luna-primary/10 disabled:opacity-50"
      >
        <Icon name="local_shipping" className="text-sm!" /> {busy ? 'Đang ghi nhận…' : 'GHN giao thành công (demo)'}
      </button>
      {error && <span role="alert" className="text-xs text-luna-danger">{error}</span>}
    </div>
  )
}

function ItemCell({ order, onDelivered }: { order: OutboundOrder; onDelivered: (orderId: string) => void }) {
  const done = order.status === 'HANDED_OVER'
  return (
    <div className="flex min-w-0 items-center gap-3">
      {order.image_url ? (
        <Photo url={order.image_url} alt="" className={`size-12 shrink-0 rounded-lg border border-white/10 object-cover ${done ? 'opacity-50 grayscale' : ''}`} />
      ) : (
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-luna-card text-luna-muted">
          <Icon name="package_2" />
        </span>
      )}
      <div className="min-w-0">
        <p className={`font-semibold leading-snug ${done ? 'text-luna-muted' : 'text-luna-text'}`}>{order.item_name}</p>
        <p className="mt-0.5 text-xs tabular-nums text-luna-muted">
          {done && order.handed_over_at ? `Bàn giao lúc ${hm.format(new Date(order.handed_over_at))}` : `Đóng gói lúc ${hm.format(new Date(order.packed_at))}`}
        </p>
        <DeliveredAction order={order} onDelivered={onDelivered} />
      </div>
    </div>
  )
}

function CarrierCell({ order }: { order: OutboundOrder }) {
  const c = CARRIER[order.carrier]
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-luna-text">
        <Icon name={c.icon} className={`text-lg! ${order.carrier === 'BLUEMOON_SECURE' ? 'text-luna-primary' : 'text-[#f5b94a]'}`} />
        {c.label}
      </p>
      <p className="mt-0.5 text-xs text-luna-muted">
        {order.tracking_code ? (
          <>
            Vận đơn <span className="tabular-nums text-luna-body">{order.tracking_code}</span>
          </>
        ) : (
          order.carrier_note
        )}
      </p>
    </div>
  )
}

function SealCell({ order }: { order: OutboundOrder }) {
  if (!order.seal_code) {
    return (
      <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${WARN}`}>
        <Icon name="hourglass_top" className="text-base!" /> Chưa niêm phong
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="rounded-md border border-white/10 bg-luna-bg px-2 py-1 font-mono text-xs font-semibold tracking-wide whitespace-nowrap text-luna-text">{order.seal_code}</span>
      <Icon
        name={order.status === 'HANDED_OVER' ? 'done_all' : order.seal_verified ? 'verified' : 'gpp_maybe'}
        className={`text-lg! ${order.status === 'HANDED_OVER' ? 'text-luna-muted' : order.seal_verified ? 'text-luna-success' : WARN}`}
      />
      <span className="sr-only">{order.seal_verified ? 'Seal đã đối chiếu' : 'Seal chưa đối chiếu'}</span>
    </span>
  )
}

function SelectBox({ order, checked, selectable, onToggle }: RowProps) {
  return selectable ? (
    <Checkbox label={`Chọn ${order.item_name}`} checked={checked} onChange={onToggle} />
  ) : (
    <span title={lockedReason(order)} className="grid size-5 place-items-center text-luna-line">
      <Icon name={order.status === 'HANDED_OVER' ? 'check' : 'lock'} className="text-lg!" />
      <span className="sr-only">{lockedReason(order)}</span>
    </span>
  )
}

function OutboundRow(props: RowProps) {
  const { order, checked } = props
  const done = order.status === 'HANDED_OVER'
  return (
    <tr className={`transition ${checked ? 'bg-luna-primary/[0.05]' : 'hover:bg-white/[0.02]'}`}>
      <td className="py-4 pl-5">
        <SelectBox {...props} />
      </td>
      <td className="px-3 py-4">
        <ItemCell order={order} onDelivered={props.onDelivered} />
      </td>
      <td className="px-3 py-4">
        <p className={`font-medium ${done ? 'text-luna-muted' : 'text-luna-text'}`}>{order.recipient_name}</p>
        <p className="truncate text-sm text-luna-muted" title={order.recipient_address}>
          {order.recipient_address}
        </p>
        <p className="text-xs tabular-nums text-luna-muted">{order.recipient_phone_masked}</p>
      </td>
      <td className="px-3 py-4 text-right">
        <p className={`font-bold tabular-nums whitespace-nowrap ${done ? 'text-luna-muted' : 'text-luna-primary'}`}>{formatDong(order.insured_value)}</p>
        <p className="mt-0.5 text-xs text-luna-muted">{order.package_note}</p>
      </td>
      <td className="px-3 py-4">
        <CarrierCell order={order} />
      </td>
      <td className="px-5 py-4">
        <SealCell order={order} />
      </td>
    </tr>
  )
}

function OutboundCard(props: RowProps) {
  const { order, checked } = props
  return (
    <li className={`flex gap-3 p-4 ${checked ? 'bg-luna-primary/[0.05]' : ''}`}>
      <div className="pt-3">
        <SelectBox {...props} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <ItemCell order={order} onDelivered={props.onDelivered} />
        <div className="text-sm">
          <p className="font-medium text-luna-text">
            {order.recipient_name} <span className="text-xs font-normal tabular-nums text-luna-muted">· {order.recipient_phone_masked}</span>
          </p>
          <p className="text-luna-muted">{order.recipient_address}</p>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <CarrierCell order={order} />
          <div className="text-right">
            <p className="font-bold tabular-nums text-luna-primary">{formatDong(order.insured_value)}</p>
            <p className="text-xs text-luna-muted">{order.package_note}</p>
          </div>
        </div>
        <SealCell order={order} />
      </div>
    </li>
  )
}

function HandoverDialog({ orders, total, onCancel, onDone }: { orders: OutboundOrder[]; total: number; onCancel: () => void; onDone: (count: number) => void }) {
  const [sealChecked, setSealChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  async function confirm(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await warehouseService.handoverOutboundOrders(orders.map((o) => o.order_id))
      onDone(result.handed_over)
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
    }
  }

  const byCarrier = Object.entries(
    orders.reduce<Record<string, number>>((acc, o) => ({ ...acc, [CARRIER[o.carrier].label]: (acc[CARRIER[o.carrier].label] ?? 0) + 1 }), {}),
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="handover-title"
        onSubmit={confirm}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl border border-luna-primary/10 bg-luna-surface p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="handover-title" className="text-xl font-bold text-luna-text">Ký biên bản bàn giao</h2>
        <p className="mt-1.5 text-sm text-luna-body">
          {orders.length} kiện · tổng bảo hiểm <b className="tabular-nums text-luna-text">{formatDong(total)}</b> ·{' '}
          {byCarrier.map(([name, n]) => `${n} kiện ${name}`).join(', ')}
        </p>

        <ul className="mt-4 min-h-0 flex-1 divide-y divide-white/5 overflow-y-auto rounded-lg border border-white/5 bg-luna-bg/60">
          {orders.map((o) => (
            <li key={o.order_id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 truncate text-luna-text">{o.item_name}</span>
              <span className="shrink-0 font-mono text-xs text-luna-body">{o.seal_code}</span>
            </li>
          ))}
        </ul>

        <label className="mt-4 flex items-start gap-3 rounded-lg bg-luna-card/70 p-3 text-sm leading-6 text-luna-text">
          <input type="checkbox" checked={sealChecked} onChange={(e) => setSealChecked(e.target.checked)} className="mt-1 size-4 shrink-0 accent-luna-primary" />
          Tôi đã đối chiếu số seal và kiểm tra keo hologram của từng kiện với tài xế. Sau khi ký, kiện chuyển sang "Đã bàn giao" và không chọn lại được.
        </label>

        {error && (
          <p role="alert" className="mt-3 flex items-start gap-1.5 text-sm text-luna-danger">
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
          <button type="submit" disabled={!sealChecked || busy} className="nx-gold min-h-11 px-5 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? 'Đang ký…' : `Ký bàn giao ${orders.length} kiện`}
          </button>
        </div>
      </form>
    </div>
  )
}
