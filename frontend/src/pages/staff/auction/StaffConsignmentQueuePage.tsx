import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { auctionCard, auctionGhostButton } from '../../../components/staff/auction/auctionOpsStyles'
import { useCountdown } from '../../../hooks/useCountdown'
import { useNow } from '../../../hooks/useNow'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import { useAuth } from '../../../state/authStore'
import type {
  ConsignmentQueueItem,
  ConsignmentQueueResponse,
  ConsignmentQueueSort,
  ConsignmentQueueTab,
  OwnerTier,
} from '../../../types/staffAuction'
import { formatDong, formatRate, pad2 } from '../../../utils/format'
import { MISSING_CONSIGNMENT_MESSAGE, pricingPathAfterClaim, staffAuctionPricingPath } from '../../../utils/staffPaths'
import { sameUser } from '../../../utils/sameUser'

const PAGE_SIZE = 5
/** Tự đồng bộ hàng đợi mỗi 15 giây để thấy hồ sơ người khác vừa nhận */
const POLL_MS = 15_000
/** Hồ sơ chờ quá mốc này được tô cảnh báo */
const WAIT_WARNING_MS = 3 * 60 * 60_000

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const decimal1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

const TABS: { value: ConsignmentQueueTab; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'OPEN', label: 'Chờ nhận việc' },
  { value: 'IN_PROGRESS', label: 'Đang thẩm định giá' },
  { value: 'DONE', label: 'Đã hoàn tất duyệt' },
]

const SORTS: { value: ConsignmentQueueSort; label: string }[] = [
  { value: 'PRIORITY', label: 'Ưu tiên: Cao nhất' },
  { value: 'OLDEST', label: 'Gửi sớm nhất' },
  { value: 'NEWEST', label: 'Gửi gần nhất' },
  { value: 'PRICE_DESC', label: 'Giá đề xuất cao nhất' },
]

const TIER: Record<OwnerTier, { label: string; icon: string; className: string }> = {
  VIP_DIAMOND: { label: 'VIP Diamond', icon: 'diamond', className: 'bg-luna-primary/10 text-luna-primary' },
  VIP_GOLD: { label: 'VIP Gold', icon: 'workspace_premium', className: 'bg-luna-primary/10 text-luna-primary' },
  TRUSTED: { label: 'Thân thiết', icon: 'shield', className: 'bg-luna-card text-luna-body' },
  COLLECTOR: { label: 'Nhà sưu tầm', icon: 'palette', className: 'bg-luna-card text-luna-body' },
}

/** 15 phút trước · 1,5 giờ trước · 2 ngày trước */
function agoText(iso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  if (minutes < 60) return `${minutes} phút trước`
  if (minutes < 24 * 60) return `${decimal1.format(Math.round(minutes / 6) / 10)} giờ trước`
  return `${Math.floor(minutes / 1440)} ngày trước`
}

/** 2_800_000_000 → "2,8 tỷ", 32_500_000 → "32,5 tr" */
const shortMoney = (n: number) => (n >= 1e9 ? `${decimal1.format(n / 1e9)} tỷ` : `${decimal1.format(n / 1e6)} tr`)

/** Hàng đợi ký gửi của Staff nhóm AUCTION: nhận hồ sơ theo FIFO (ưu tiên VIP) rồi thẩm định & đề xuất giá. */
export function StaffConsignmentQueuePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const now = useNow(30_000)
  const [tab, setTab] = useState<ConsignmentQueueTab>('ALL')
  const [sort, setSort] = useState<ConsignmentQueueSort>('PRIORITY')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [page, setPage] = useState(1)
  const [tick, setTick] = useState(0)
  const [data, setData] = useState<ConsignmentQueueResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    staffAuctionService
      .listConsignmentQueue({ tab, sort, category: category || undefined, q: submitted || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tab, sort, category, submitted, page, tick])

  useEffect(() => {
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [reload])

  function changeFilter(apply: () => void) {
    apply()
    setPage(1)
  }

  function search(e: FormEvent) {
    e.preventDefault()
    changeFilter(() => setSubmitted(query.trim()))
  }

  /** Nhận hồ sơ rồi chuyển thẳng sang màn thẩm định & đề xuất giá */
  async function claim(taskId?: string, consignmentId?: string) {
    setBusy(taskId ?? 'next')
    setActionError(null)
    try {
      const task = taskId ? await staffAuctionService.claimConsignment(taskId) : await staffAuctionService.claimNextConsignment()
      const path = pricingPathAfterClaim(task, consignmentId)
      if (path) {
        navigate(path)
      } else {
        setActionError(MISSING_CONSIGNMENT_MESSAGE)
        reload()
      }
    } catch (cause) {
      setActionError(getErrorMessage(cause))
      reload()
    } finally {
      setBusy(null)
    }
  }

  async function release(taskId: string) {
    setBusy(taskId)
    setActionError(null)
    try {
      await staffAuctionService.releaseConsignment(taskId)
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(null)
      reload()
    }
  }

  const summary = data?.summary
  const pageInfo = data?.pagination
  const from = pageInfo && pageInfo.total_items ? (pageInfo.page - 1) * pageInfo.size + 1 : 0
  const to = pageInfo ? Math.min(pageInfo.page * pageInfo.size, pageInfo.total_items) : 0
  const totalTasks = summary ? summary.open + summary.in_progress + summary.done_today : 0
  const ratio = (n: number) => (totalTasks ? n / totalTasks : 0)
  const isMine = (item: ConsignmentQueueItem) => !!user && sameUser(item.assignee?.user_id, user.user_id)
  const held = data?.mine[0]

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-[0.16em]">
            <span className="rounded-md bg-luna-primary/10 px-2 py-1 text-luna-primary">Hàng đợi ký gửi</span>
            <span className="text-luna-muted">Phân bổ tự động · FIFO</span>
          </p>
          <h1 className="bm-ui-title mt-3 text-[2rem] text-luna-text sm:text-[2.5rem]">Hàng đợi ký gửi đấu giá</h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">
            Hiện vật khách hàng gửi yêu cầu ký gửi lên sàn đấu giá Luna Cyana, phân bổ theo cơ chế nhận việc FIFO và ưu tiên hạng VIP.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void claim()}
          disabled={busy != null || !data?.next_up}
          className="group flex min-h-16 items-center gap-4 rounded-2xl border border-luna-primary/25 bg-luna-card px-5 py-3 text-left shadow-[0_0_24px_rgb(116_220_229/0.12)] transition hover:border-luna-primary/60 disabled:cursor-not-allowed disabled:opacity-50 lg:max-w-sm"
        >
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-luna-primary shadow-[0_0_0_3px_rgb(116_220_229/0.2)]" />
          <Icon name="bolt" className="text-2xl text-luna-primary" />
          <span className="min-w-0">
            <span className="block text-lg font-bold text-luna-primary group-hover:text-luna-primary-soft">
              {busy === 'next' ? 'Đang nhận việc…' : 'Nhận việc tiếp theo (FIFO)'}
            </span>
            <span className="block truncate text-xs text-luna-muted">
              {data?.next_up ? `Kế tiếp: ${data.next_up.title}` : data ? 'Hàng đợi đang trống' : ' '}
            </span>
          </span>
        </button>
      </header>

      {(error || actionError) && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>{error ? `Không tải được hàng đợi. ${error}` : actionError}</span>
          <button
            type="button"
            onClick={() => {
              setActionError(null)
              reload()
            }}
            className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text"
          >
            {error ? 'Thử lại' : 'Đóng'}
          </button>
        </div>
      )}

      <section aria-label="Số liệu hàng đợi" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <QueueKpi
          title="Chờ tiếp nhận"
          tag={summary && `+${summary.open_new_today} hồ sơ mới`}
          value={summary && pad2(summary.open)}
          unit="yêu cầu"
          progress={summary && ratio(summary.open)}
        />
        <QueueKpi
          title="Đang định giá"
          tag={summary && `${summary.appraisers} chuyên viên`}
          value={summary && pad2(summary.in_progress)}
          unit="hồ sơ"
          progress={summary && ratio(summary.in_progress)}
          muted
        />
        <QueueKpi
          title="Đã duyệt hôm nay"
          tag={summary && `${formatRate(summary.sla_rate, 0)} SLA`}
          value={summary && pad2(summary.done_today)}
          unit="hiện vật"
          progress={summary?.sla_rate}
        />
        <QueueKpi
          title="Giá trị ước tính sàn"
          tag={summary?.batch_label}
          value={summary && formatDong(summary.estimated_floor_value)}
          progress={summary && Math.min(1, summary.estimated_floor_value / summary.batch_target_value)}
          small
        />
      </section>

      <section aria-label="Danh sách hồ sơ ký gửi" className="flex flex-col gap-4">
        <div className={`${auctionCard} flex flex-col gap-4 p-4 sm:p-5`}>
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div role="tablist" aria-label="Trạng thái hồ sơ" className="relative flex gap-1 overflow-x-auto rounded-xl bg-luna-bg p-1">
              {TABS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.value}
                  onClick={() => changeFilter(() => setTab(t.value))}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
                    tab === t.value ? 'bg-luna-card text-luna-primary' : 'text-luna-body hover:text-luna-text'
                  }`}
                >
                  {t.label}
                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs tabular-nums text-luna-body">{data ? pad2(data.counts[t.value]) : '–'}</span>
                </button>
              ))}
            </div>
            <p className="inline-flex items-center gap-2 text-sm text-luna-muted">
              <Icon name="sync" className="text-lg text-luna-primary" />
              Đồng bộ lúc{' '}
              <time className="font-semibold tabular-nums text-luna-text">{data ? clock.format(new Date(data.synced_at)) : '–'}</time>
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
            <form role="search" onSubmit={search} className="relative">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xl text-luna-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                maxLength={100}
                aria-label="Tìm hồ sơ ký gửi"
                placeholder="Tìm theo tên hiện vật, chủ sở hữu…"
                className="h-11 w-full rounded-lg border border-white/5 bg-luna-bg pl-10 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
              />
            </form>
            <SelectBox
              label="Danh mục hiện vật"
              value={category}
              onChange={(v) => changeFilter(() => setCategory(v))}
              options={[{ value: '', label: 'Danh mục: Tất cả' }, ...(data?.categories ?? []).map((c) => ({ value: c, label: c }))]}
              icon="expand_more"
            />
            <SelectBox
              label="Sắp xếp"
              value={sort}
              onChange={(v) => changeFilter(() => setSort(v as ConsignmentQueueSort))}
              options={SORTS}
              icon="sort"
            />
          </div>
        </div>

        <div className={`${auctionCard} overflow-hidden`}>
          {/* relative: giữ phần tử sr-only (absolute) trong vùng cuộn, tránh kéo giãn trang trên mobile */}
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left">
              <thead>
                <tr className="text-xs font-bold uppercase tracking-[0.12em] text-luna-muted">
                  <th scope="col" className="px-5 py-4 font-bold">Hình ảnh & hiện vật</th>
                  <th scope="col" className="px-4 py-4 font-bold">Chủ sở hữu / Phân hạng</th>
                  <th scope="col" className="px-4 py-4 text-right font-bold">Giá đề xuất</th>
                  <th scope="col" className="px-4 py-4 font-bold">Thời gian gửi</th>
                  <th scope="col" className="px-5 py-4 text-right font-bold">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {!data && !error && <SkeletonRows />}
                {data?.data.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-sm text-luna-muted">
                      Không có hồ sơ nào khớp bộ lọc.
                    </td>
                  </tr>
                )}
                {data?.data.map((item) => (
                  <QueueRow
                    key={item.task_id}
                    item={item}
                    now={now}
                    mine={isMine(item)}
                    busy={busy === item.task_id}
                    disabled={busy != null}
                    onClaim={() => void claim(item.task_id, item.consignment_id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {pageInfo && pageInfo.total_items > 0 && (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-white/5 px-5 py-4 sm:flex-row">
              <p className="text-sm text-luna-muted">
                Hiển thị <b className="tabular-nums text-luna-text">{from} – {to}</b> trong tổng số{' '}
                <b className="tabular-nums text-luna-primary">{pageInfo.total_items}</b> hồ sơ ký gửi
              </p>
              <Pagination page={pageInfo.page} totalPages={pageInfo.total_pages} onChange={setPage} />
            </div>
          )}
        </div>
      </section>

      {held && (
        <HeldTaskBar
          item={held}
          extra={(data?.mine.length ?? 1) - 1}
          busy={busy === held.task_id}
          onRelease={() => void release(held.task_id)}
        />
      )}
    </div>
  )
}

function QueueKpi({
  title,
  tag,
  value,
  unit,
  progress,
  muted = false,
  small = false,
}: {
  title: string
  tag: string | undefined
  value: string | undefined
  unit?: string
  progress: number | undefined
  muted?: boolean
  small?: boolean
}) {
  return (
    <div className={`${auctionCard} flex flex-col p-5`}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-xs font-bold uppercase tracking-[0.12em] text-luna-body">{title}</span>
        {tag && <span className="text-xs font-bold text-luna-primary">{tag}</span>}
      </p>
      <p className="mt-3 flex items-baseline gap-2">
        <span className={`font-bold tabular-nums text-luna-text ${small ? 'text-2xl sm:text-[1.75rem]' : 'text-4xl'}`}>{value ?? '–'}</span>
        {unit && <span className="text-base text-luna-muted">{unit}</span>}
      </p>
      <div className="mt-auto pt-4">
        <div className="h-1 overflow-hidden rounded-full bg-white/5">
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${muted ? 'bg-luna-muted' : 'bg-luna-primary'}`}
            style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function SelectBox({
  label,
  value,
  onChange,
  options,
  icon,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  icon: string
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full appearance-none rounded-lg border border-white/5 bg-luna-bg pl-4 pr-10 text-sm font-semibold text-luna-text focus:border-luna-primary/60 focus:outline-none md:w-auto"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name={icon} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
    </label>
  )
}

function QueueRow({
  item,
  now,
  mine,
  busy,
  disabled,
  onClaim,
}: {
  item: ConsignmentQueueItem
  now: number
  mine: boolean
  busy: boolean
  disabled: boolean
  onClaim: () => void
}) {
  const tier = item.owner_tier && TIER[item.owner_tier]
  const vip = item.owner_tier === 'VIP_DIAMOND' || item.owner_tier === 'VIP_GOLD'
  const waitedLong = item.status === 'OPEN' && now - Date.parse(item.created_at) > WAIT_WARNING_MS
  const accent = mine ? 'bg-luna-danger' : item.owner_tier === 'VIP_DIAMOND' && item.status === 'OPEN' ? 'bg-luna-primary' : 'bg-white/10'

  let action: ReactNode
  if (item.status === 'OPEN') {
    action = (
      <button type="button" onClick={onClaim} disabled={disabled} className={auctionGhostButton}>
        {busy ? 'Đang nhận…' : 'Nhận việc'}
      </button>
    )
  } else if (mine) {
    action = (
      <Link to={staffAuctionPricingPath(item.consignment_id)} className="nx-gold inline-flex min-h-10 items-center gap-1.5 px-4 text-sm!">
        Tiếp tục <Icon name="arrow_forward" className="text-lg!" />
      </Link>
    )
  } else if (item.status === 'IN_PROGRESS') {
    action = (
      <span className="inline-flex flex-col items-end text-xs text-luna-muted">
        <span className="font-semibold text-luna-text">Đang định giá</span>
        {item.assignee?.full_name}
      </span>
    )
  } else {
    action = (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-luna-primary">
        <Icon name="task_alt" className="text-lg" /> Đã duyệt
      </span>
    )
  }

  return (
    <tr className="border-t border-white/5 transition odd:bg-white/[0.015] hover:bg-white/[0.03]">
      <td className="relative py-4 pl-5 pr-4">
        <span aria-hidden className={`absolute inset-y-4 left-0 w-1 rounded-r-full ${accent}`} />
        <div className="flex items-center gap-4">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-luna-bg">
            <Photo url={item.image_url} alt={item.title} className="size-full object-cover" />
            {vip && <span className="absolute bottom-1 right-1 rounded bg-luna-bg/85 px-1 text-[0.625rem] font-bold text-luna-primary">VIP</span>}
          </div>
          <div className="min-w-0">
            <p className="line-clamp-2 font-bold text-luna-text">{item.title}</p>
            <p className="mt-1 text-sm text-luna-muted">
              {item.category} · {item.note}
            </p>
          </div>
        </div>
      </td>
      <td className="px-4 py-4">
        <p className="font-semibold text-luna-text">{item.owner_name}</p>
        {tier ? (
          <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tier.className}`}>
            <Icon name={tier.icon} className="text-sm" /> {tier.label}
          </span>
        ) : (
          <span className="mt-1.5 inline-block text-xs text-luna-muted">Khách lẻ</span>
        )}
      </td>
      <td className="px-4 py-4 text-right">
        <p className={`text-lg font-bold tabular-nums ${vip ? 'text-luna-primary' : 'text-luna-text'}`}>{formatDong(item.proposed_price)}</p>
        <p className="mt-1 text-xs text-luna-muted">Bảo hiểm tạm: {shortMoney(item.insured_value)}</p>
      </td>
      <td className="px-4 py-4">
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm ${waitedLong || mine ? 'text-luna-danger' : 'text-luna-body'}`}>
          <Icon name="schedule" className="text-base" /> {agoText(item.created_at, now)}
        </span>
      </td>
      <td className="py-4 pl-4 pr-5 text-right">{action}</td>
    </tr>
  )
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: PAGE_SIZE }, (_, i) => (
        <tr key={i} className="border-t border-white/5">
          <td colSpan={5} className="px-5 py-4">
            <div className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
          </td>
        </tr>
      ))}
    </>
  )
}

/** Thanh nhắc hồ sơ đang giữ: tiếp tục thẩm định hoặc trả về hàng đợi */
function HeldTaskBar({ item, extra, busy, onRelease }: { item: ConsignmentQueueItem; extra: number; busy: boolean; onRelease: () => void }) {
  return (
    <section
      aria-label="Hồ sơ đang giữ"
      className={`${auctionCard} sticky bottom-4 z-10 flex flex-col gap-4 border-l-4 border-l-luna-primary p-4 shadow-[0_12px_40px_rgb(1_10_17/0.45)] sm:p-5 lg:flex-row lg:items-center`}
    >
      <span className="hidden size-12 shrink-0 place-items-center rounded-xl bg-luna-card text-luna-primary sm:grid">
        <Icon name="lock_person" className="text-2xl" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-luna-text">
          Đang giữ {1 + extra} hồ sơ: <span className="text-luna-primary">{item.title}</span>
          {extra > 0 && <span className="text-sm font-normal text-luna-muted"> và {extra} hồ sơ khác</span>}
        </p>
        <p className="mt-1 text-sm text-luna-muted">Hoàn thành thẩm định giá khởi điểm hoặc trả lại hàng đợi để chuyên viên khác nhận.</p>
      </div>
      <HeldTime item={item} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onRelease} disabled={busy} className={auctionGhostButton}>
          {busy ? 'Đang trả…' : 'Trả về hàng đợi'}
        </button>
        <Link to={staffAuctionPricingPath(item.consignment_id)} className="nx-gold inline-flex min-h-10 items-center gap-1.5 px-4 text-sm!">
          Tiếp tục thẩm định <Icon name="arrow_forward" className="text-lg!" />
        </Link>
      </div>
    </section>
  )
}

/** Có lease thì đếm ngược hạn xử lý; hàng AUCTION hiện không có lease nên hiện thời gian đã giữ */
function HeldTime({ item }: { item: ConsignmentQueueItem }) {
  const left = useCountdown(item.lease_expires_at ?? undefined)
  const now = useNow(30_000)
  if (item.lease_expires_at && left) {
    return (
      <div className="shrink-0 lg:text-right">
        <p className="text-xs font-bold uppercase tracking-wider text-luna-muted">Hạn xử lý còn lại</p>
        <p className={`inline-flex items-center gap-1.5 text-2xl font-bold tabular-nums ${left.done ? 'text-luna-danger' : 'text-luna-danger'}`}>
          <Icon name="hourglass_top" className="text-xl" />
          {pad2(left.h)}:{pad2(left.m)}:{pad2(left.s)}
        </p>
      </div>
    )
  }
  if (!item.claimed_at) return null
  const minutes = Math.max(0, Math.floor((now - Date.parse(item.claimed_at)) / 60_000))
  return (
    <div className="shrink-0 lg:text-right">
      <p className="text-xs font-bold uppercase tracking-wider text-luna-muted">Đã nhận được</p>
      <p className="inline-flex items-center gap-1.5 text-2xl font-bold tabular-nums text-luna-text">
        <Icon name="timelapse" className="text-xl text-luna-primary" />
        {minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ ${pad2(minutes % 60)}`}
      </p>
    </div>
  )
}
