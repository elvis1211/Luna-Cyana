import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { getErrorMessage } from '../../../services/apiError'
import { warehouseService } from '../../../services/warehouseService'
import type { InboundListParams, InboundListResponse, InboundMethod, InboundOrder, InboundRange, InboundStatus } from '../../../types/warehouse'
import { formatDong } from '../../../utils/format'
import { staffInboundReceivePath } from '../../../utils/staffPaths'

const PAGE_SIZE = 5
const POLL_MS = 30_000
const TZ = 'Asia/Ho_Chi_Minh'

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const hm = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const dm = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit' })

/** "13:42 · Hôm nay" / "Hôm qua" / "18/11" */
function receivedLabel(iso: string) {
  const d = new Date(iso)
  const today = dayKey.format(new Date())
  const yesterday = dayKey.format(new Date(Date.now() - 86_400_000))
  const day = dayKey.format(d) === today ? 'Hôm nay' : dayKey.format(d) === yesterday ? 'Hôm qua' : dm.format(d)
  return `${hm.format(d)} · ${day}`
}

const TABS: { value: InboundStatus | undefined; label: string; countKey: InboundStatus | 'ALL' }[] = [
  { value: undefined, label: 'Tất cả', countKey: 'ALL' },
  { value: 'IN_TRANSIT', label: 'Đang vận chuyển đến', countKey: 'IN_TRANSIT' },
  { value: 'ARRIVED', label: 'Đã đến kho – Chờ nhận', countKey: 'ARRIVED' },
  { value: 'RECEIVED', label: 'Đã nhập kho', countKey: 'RECEIVED' },
]

const RANGES: { value: InboundRange; label: string }[] = [
  { value: 'ALL', label: 'Mọi thời điểm' },
  { value: 'TODAY', label: 'Hôm nay' },
  { value: '7D', label: '7 ngày qua' },
  { value: '30D', label: '30 ngày qua' },
]

const STATUS_STYLE: Record<InboundStatus, { label: string; icon: string; chip: string }> = {
  IN_TRANSIT: { label: 'Đang vận chuyển', icon: 'local_shipping', chip: 'border-white/10 bg-luna-card text-luna-text' },
  ARRIVED: { label: 'Chờ tiếp nhận', icon: 'pending', chip: 'border-[#f5b94a]/30 bg-luna-warning/10 text-[#f5b94a]' },
  RECEIVED: { label: 'Đã nhập kho', icon: 'inventory', chip: 'border-luna-success/30 bg-luna-success/10 text-luna-success' },
  ISSUE: { label: 'Có sai lệch', icon: 'report', chip: 'border-luna-danger/40 bg-luna-danger-fill text-luna-danger' },
}

/** Mục "Nhận hàng" dùng lại danh sách này, mặc định lọc kiện đã tới cửa nhập */
const VARIANT = {
  all: {
    title: 'Đơn gửi kho',
    description: 'Theo dõi và tiếp nhận các hiện vật ký gửi từ người bán và nhà sưu tầm gửi về trung tâm kiểm định.',
    status: undefined as InboundStatus | undefined,
  },
  receive: {
    title: 'Nhận hàng',
    description: 'Kiện đã tới cửa nhập. Mở từng kiện để kiểm đếm ngoại quan, chụp ảnh khui kiện và xếp vào vị trí lưu kho.',
    status: 'ARRIVED' as InboundStatus | undefined,
  },
}

const METHOD_STYLE: Record<InboundMethod, { label: string; icon: string }> = {
  CARRIER: { label: 'Gửi qua GHN', icon: 'local_shipping' },
  DROP_OFF: { label: 'Tự mang đến kho', icon: 'storefront' },
}

const fieldBase =
  'h-11 rounded-lg border border-white/10 bg-luna-bg text-sm text-luna-text transition focus:border-luna-primary/60 focus:outline-none'

/** Đơn gửi kho: theo dõi hiện vật đang về kho, đã tới cửa nhập và đã nhập kho (nhóm OPERATIONS). */
export function StaffInboundOrdersPage({ variant = 'all' }: { variant?: keyof typeof VARIANT }) {
  const copy = VARIANT[variant]
  const [status, setStatus] = useState<InboundStatus | undefined>(copy.status)
  const [range, setRange] = useState<InboundRange>('ALL')
  const [method, setMethod] = useState<InboundMethod | ''>('')
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [page, setPage] = useState(1)
  const [tick, setTick] = useState(0)
  const [data, setData] = useState<InboundListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  /** Khoá của lượt tải đã xong; khác khoá hiện tại nghĩa là đang tải */
  const [loadedKey, setLoadedKey] = useState('')

  const filters: Omit<InboundListParams, 'page' | 'size'> = { status, range, method: method || undefined, q: submitted || undefined }
  const requestKey = JSON.stringify([status, range, method, submitted, page, tick])
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true
    warehouseService
      .listInboundOrders({ status, range, method: method || undefined, q: submitted || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setLoadedKey(JSON.stringify([status, range, method, submitted, page, tick])))
    return () => {
      active = false
    }
  }, [status, range, method, submitted, page, tick])

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  /** Đổi bộ lọc thì quay về trang 1 */
  function refilter(apply: () => void) {
    apply()
    setPage(1)
  }

  function search(e: FormEvent) {
    e.preventDefault()
    refilter(() => setSubmitted(query.trim()))
  }

  /** Xuất sổ nhận: toàn bộ đơn khớp bộ lọc hiện tại, dạng CSV mở được bằng Excel */
  async function exportLedger() {
    setExporting(true)
    try {
      const all = await warehouseService.listInboundOrders({ ...filters, page: 1, size: 1000 })
      const header = ['Mã đơn', 'Thời điểm tạo', 'Hiện vật', 'Chi tiết', 'Người gửi', 'Điện thoại', 'Phương thức', 'Mã vận đơn', 'Giá trị ước tính (đ)', 'Bảo quản', 'Trạng thái']
      const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
      const lines = all.data.map((o) =>
        [
          o.order_id,
          new Date(o.created_at).toLocaleString('vi-VN', { timeZone: TZ }),
          o.item_name,
          o.item_detail,
          o.sender_name,
          o.sender_phone ?? '',
          METHOD_STYLE[o.method].label,
          o.tracking_code ?? '',
          o.estimated_value,
          o.handling_note,
          STATUS_STYLE[o.status].label,
        ]
          .map(cell)
          .join(','),
      )
      const csv = '﻿' + [header.map(cell).join(','), ...lines].join('\r\n')
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `so-nhan-kho-${dayKey.format(new Date())}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setExporting(false)
    }
  }

  const filtered = !!(submitted || method || range !== 'ALL')

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">{copy.title}</h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">{copy.description}</p>
          {data && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-luna-muted">
              <span className="inline-flex items-center gap-2 font-semibold text-luna-primary">
                <span aria-hidden className="size-2 rounded-full bg-luna-primary shadow-[0_0_0_3px_rgb(116_220_229/0.18)]" />
                {data.summary.hub_name}
              </span>
              <span>
                Cập nhật lúc <time className="tabular-nums text-luna-text" dateTime={data.summary.synced_at}>{clock.format(new Date(data.summary.synced_at))}</time>
              </span>
            </p>
          )}
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:flex">
          <SummaryTile label="Đang chờ xử lý">
            <span className="text-2xl font-bold tabular-nums text-luna-primary">{data?.summary.pending_items ?? '–'}</span>
            <span className="text-sm text-luna-body"> hiện vật</span>
          </SummaryTile>
          <SummaryTile label="Tổng giá trị tạm tính">
            <span className="text-xl font-bold tabular-nums whitespace-nowrap text-luna-text sm:text-2xl">{data ? formatDong(data.summary.pending_value) : '–'}</span>
          </SummaryTile>
        </dl>
      </header>

      <nav aria-label="Lọc theo trạng thái" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {TABS.map((tab) => {
          const active = tab.value === status
          const count = data?.counts[tab.countKey]
          return (
            <button
              key={tab.countKey}
              type="button"
              aria-pressed={active}
              onClick={() => refilter(() => setStatus(tab.value))}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap transition ${
                active
                  ? 'border-luna-primary bg-luna-primary text-luna-on-primary'
                  : 'border-white/10 bg-luna-surface text-luna-text hover:border-luna-primary/40 hover:text-luna-text'
              }`}
            >
              {tab.value === 'ARRIVED' && <span aria-hidden className={`size-2 rounded-full ${active ? 'bg-luna-on-primary' : 'bg-luna-warning'}`} />}
              {tab.label}
              {count != null && (
                <span className={`rounded-md px-1.5 text-xs tabular-nums ${active ? 'bg-luna-on-primary/15' : 'bg-white/5 text-luna-body'}`}>{count}</span>
              )}
            </button>
          )
        })}
      </nav>

      <section aria-label="Bộ lọc" className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-luna-surface p-4 lg:flex-row lg:items-center">
        <form role="search" onSubmit={search} className="relative min-w-0 flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (!e.target.value && submitted) refilter(() => setSubmitted(''))
            }}
            maxLength={100}
            aria-label="Tìm đơn gửi kho"
            placeholder="Tìm theo hiện vật, người gửi, số điện thoại, mã vận đơn…"
            className={`${fieldBase} w-full pl-9 pr-3 placeholder:text-luna-muted`}
          />
        </form>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:flex sm:flex-wrap">
          <SelectField label="Ngày tạo đơn" icon="calendar_month" value={range} onChange={(v) => refilter(() => setRange(v as InboundRange))}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </SelectField>
          <SelectField label="Phương thức giao" icon="conveyor_belt" value={method} onChange={(v) => refilter(() => setMethod(v as InboundMethod | ''))}>
            <option value="">Mọi phương thức</option>
            <option value="CARRIER">Gửi qua GHN</option>
            <option value="DROP_OFF">Tự mang đến kho</option>
          </SelectField>
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            aria-label="Tải lại danh sách"
            title="Tải lại danh sách"
            className="grid size-11 place-items-center rounded-lg border border-white/10 bg-luna-bg text-luna-body transition hover:border-luna-primary/40 hover:text-luna-primary"
          >
            <Icon name="refresh" className={`text-xl! ${loading && data ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => void exportLedger()}
            disabled={exporting || !data?.pagination.total_items}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="download" className="text-lg!" /> {exporting ? 'Đang xuất…' : 'Xuất sổ nhận'}
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được danh sách đơn gửi kho. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Danh sách đơn gửi kho" className="overflow-hidden rounded-2xl border border-white/5 bg-luna-surface">
        {!data ? (
          !error && <p className="p-6 text-sm text-luna-muted">Đang tải…</p>
        ) : data.data.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <Icon name={filtered ? 'search_off' : 'inventory_2'} className="text-3xl! text-luna-muted" />
            <p className="font-semibold text-luna-text">{filtered ? 'Không có đơn nào khớp bộ lọc' : 'Chưa có đơn gửi kho nào'}</p>
            <p className="text-sm text-luna-muted">
              {filtered ? 'Thử nới khoảng ngày, đổi phương thức giao hoặc xoá từ khoá tìm kiếm.' : 'Đơn ký gửi mới sẽ hiện ở đây khi người gửi đăng ký.'}
            </p>
          </div>
        ) : (
          <>
            <table className={`hidden w-full table-fixed text-left lg:table ${loading ? 'opacity-60' : ''}`}>
              <thead className="bg-luna-bg/50 text-xs font-semibold tracking-wide text-luna-muted uppercase">
                <tr>
                  <th scope="col" className="w-[34%] px-5 py-3">Hiện vật ký gửi</th>
                  <th scope="col" className="w-[19%] px-4 py-3">Người gửi</th>
                  <th scope="col" className="w-[16%] px-4 py-3">Phương thức</th>
                  <th scope="col" className="w-[15%] px-4 py-3 text-right">Giá trị ước tính</th>
                  <th scope="col" className="w-[16%] px-5 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {data.data.map((o) => (
                  <OrderRow key={o.order_id} order={o} />
                ))}
              </tbody>
            </table>
            <ul className={`divide-y divide-white/5 lg:hidden ${loading ? 'opacity-60' : ''}`}>
              {data.data.map((o) => (
                <OrderCard key={o.order_id} order={o} />
              ))}
            </ul>
          </>
        )}

        {data && data.data.length > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-white/5 px-5 py-4 text-sm text-luna-muted sm:flex-row">
            <span>
              Hiển thị <b className="text-luna-text">{data.data.length}</b> trên tổng số <b className="text-luna-text">{data.pagination.total_items}</b> đơn
            </span>
            <Pagination page={page} totalPages={data.pagination.total_pages} onChange={setPage} />
          </div>
        )}
      </section>
    </div>
  )
}

function SummaryTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-white/5 bg-luna-surface px-4 py-3">
      <dt className="text-sm font-semibold text-luna-muted">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  )
}

function SelectField({
  label,
  icon,
  value,
  onChange,
  children,
}: {
  label: string
  icon: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <label className="relative col-span-2 min-w-0 sm:w-48">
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

function ItemCell({ order }: { order: InboundOrder }) {
  return (
    <div className="flex min-w-0 items-center gap-3.5">
      {order.image_url ? (
        <Photo url={order.image_url} alt="" className="size-14 shrink-0 rounded-lg border border-white/10 object-cover" />
      ) : (
        <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-luna-card text-luna-muted">
          <Icon name="package_2" />
        </span>
      )}
      <div className="min-w-0">
        <p className="font-semibold leading-snug text-luna-text">{order.item_name}</p>
        <p className="mt-0.5 text-sm leading-snug text-luna-muted">{order.item_detail}</p>
        <p className="mt-1 text-xs tabular-nums text-luna-muted">Tạo đơn {receivedLabel(order.created_at)}</p>
      </div>
    </div>
  )
}

function MethodCell({ order }: { order: InboundOrder }) {
  const m = METHOD_STYLE[order.method]
  return (
    <div className="min-w-0">
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-luna-text">
        <Icon name={m.icon} className="text-lg! text-luna-primary" /> {m.label}
      </span>
      <p className="mt-0.5 text-xs text-luna-muted">
        {order.tracking_code ? (
          <>
            Vận đơn <span className="font-medium tabular-nums text-luna-body">{order.tracking_code}</span>
          </>
        ) : (
          order.method_note
        )}
      </p>
    </div>
  )
}

function StatusCell({ order }: { order: InboundOrder }) {
  const s = STATUS_STYLE[order.status]
  const location = useLocation()
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold whitespace-nowrap ${s.chip}`}>
        <Icon name={s.icon} className="text-sm!" /> {s.label}
      </span>
      {order.status === 'ARRIVED' ? (
        <Link
          to={staffInboundReceivePath(order.order_id)}
          state={{ from: `${location.pathname}${location.search}` }}
          className="nx-gold inline-flex min-h-9 items-center gap-1.5 px-3 text-sm!"
        >
          <Icon name="move_to_inbox" className="text-base!" /> Tiếp nhận
        </Link>
      ) : order.status === 'IN_TRANSIT' ? (
        <GhnDemoArrive orderId={order.order_id} from={`${location.pathname}${location.search}`} />
      ) : (
        <span className="text-xs text-luna-muted">{order.status_note}</span>
      )}
    </div>
  )
}

/** GHN demo (chưa có webhook GHN): ghi nhận GHN đã giao kiện ký gửi tới kho rồi mở trang tiếp nhận */
function GhnDemoArrive({ orderId, from }: { orderId: string; from: string }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function arrive() {
    setBusy(true)
    setError(null)
    try {
      await warehouseService.ghnDemoArrived(orderId)
      navigate(staffInboundReceivePath(orderId), { state: { from } })
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
    }
  }
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void arrive()}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-luna-primary/40 px-3 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10 disabled:opacity-50"
      >
        <Icon name="local_shipping" className="text-base!" /> {busy ? 'Đang ghi nhận…' : 'GHN giao tới kho (demo)'}
      </button>
      {error && <span role="alert" className="text-xs text-luna-danger">{error}</span>}
    </>
  )
}

/** Số điện thoại người gửi; Seller chưa khai số thì hiện chữ thay vì làm vỡ trang */
function SenderPhone({ phone, className }: { phone: string | null | undefined; className: string }) {
  if (!phone) return <span className="text-sm text-luna-muted">Chưa có số điện thoại</span>
  return (
    <a href={`tel:${phone.replace(/\s/g, '')}`} className={className}>
      {phone}
    </a>
  )
}

function OrderRow({ order }: { order: InboundOrder }) {
  return (
    <tr className="align-middle transition hover:bg-white/[0.02]">
      <td className="px-5 py-4">
        <ItemCell order={order} />
      </td>
      <td className="px-4 py-4">
        <p className="font-medium text-luna-text">{order.sender_name}</p>
        <SenderPhone phone={order.sender_phone} className="text-sm tabular-nums text-luna-body hover:text-luna-primary" />
        <p className="text-xs text-luna-muted">{order.sender_note}</p>
      </td>
      <td className="px-4 py-4">
        <MethodCell order={order} />
      </td>
      <td className="px-4 py-4 text-right">
        <p className="font-bold tabular-nums whitespace-nowrap text-luna-text">{formatDong(order.estimated_value)}</p>
        <p className="mt-0.5 text-xs font-semibold text-luna-primary">{order.handling_note}</p>
      </td>
      <td className="px-5 py-4">
        <StatusCell order={order} />
      </td>
    </tr>
  )
}

function OrderCard({ order }: { order: InboundOrder }) {
  return (
    <li className="flex flex-col gap-4 p-4">
      <ItemCell order={order} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div className="min-w-0">
          <dt className="text-xs text-luna-muted">Người gửi</dt>
          <dd className="truncate font-medium text-luna-text">{order.sender_name}</dd>
          <dd>
            <SenderPhone phone={order.sender_phone} className="tabular-nums text-luna-body" />
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-luna-muted">Phương thức</dt>
          <dd>
            <MethodCell order={order} />
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-luna-muted">Giá trị ước tính</dt>
          <dd className="font-bold tabular-nums text-luna-text">{formatDong(order.estimated_value)}</dd>
          <dd className="text-xs font-semibold text-luna-primary">{order.handling_note}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-luna-muted">Trạng thái</dt>
          <dd className="mt-1">
            <StatusCell order={order} />
          </dd>
        </div>
      </dl>
    </li>
  )
}
