import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Photo } from '../../../components/staff/review/ReviewGallery'
import { LiveSessionTable } from '../../../components/staff/auction/AuctionOpsPanels'
import { auctionCard, auctionGhostButton } from '../../../components/staff/auction/auctionOpsStyles'
import { BidHistory, UpcomingLots } from '../../../components/staff/auction/MonitorPanels'
import { CANCEL_REASONS } from '../../../components/staff/auction/monitorConfig'
import { useNow } from '../../../hooks/useNow'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import type { AuctionMonitor, AuctionOpsDashboard, LiveSession } from '../../../types/staffAuction'
import { monitorAnnouncement } from '../../../utils/auctionMonitor'
import { formatDong, pad2 } from '../../../utils/format'
import { STAFF_AUCTION_PATHS } from '../../../utils/staffPaths'

/** Phiên đang chạy thay đổi từng giây nên kéo dữ liệu thường xuyên */
const POLL_SECONDS = 3
const time = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

/** Giám sát trực tiếp & can thiệp phiên. Không có `?auction=` thì chọn phiên đang chạy. */
export function StaffAuctionMonitorPage() {
  const [params] = useSearchParams()
  const auctionId = params.get('auction')
  return auctionId ? <MonitorDetail key={auctionId} auctionId={auctionId} /> : <SessionPicker />
}

function MonitorDetail({ auctionId }: { auctionId: string }) {
  const [data, setData] = useState<AuctionMonitor | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const now = useNow()

  useEffect(() => {
    let active = true
    staffAuctionService
      .getAuctionMonitor(auctionId)
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [auctionId, tick])

  const finished = data?.status === 'CANCELLED' || data?.status === 'ENDED' || data?.status === 'UNSOLD'

  useEffect(() => {
    if (finished) return
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_SECONDS * 1000)
    return () => window.clearInterval(id)
  }, [finished])


  if (!data) {
    return error ? (
      <section className={`${auctionCard} p-6`}>
        <h1 className="text-2xl font-semibold text-luna-text">Không mở được phiên</h1>
        <p className="mt-2 text-sm text-luna-danger">{error}</p>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={() => setTick((t) => t + 1)} className={auctionGhostButton}>
            Thử lại
          </button>
          <Link to={STAFF_AUCTION_PATHS.monitor} className={auctionGhostButton}>
            Chọn phiên khác
          </Link>
        </div>
      </section>
    ) : (
      <div className="flex flex-col gap-6">
        <div className={`${auctionCard} h-40 animate-pulse`} />
        <div className={`${auctionCard} h-96 animate-pulse`} />
      </div>
    )
  }

  const { lot } = data
  const left = Math.max(0, Date.parse(lot.ends_at) - now)
  const leader = data.bids.find((b) => b.status === 'LEADING') ?? null
  const growth = lot.opening_bid ? (lot.current_price - lot.opening_bid) / lot.opening_bid : 0
  const validBids = data.bids.filter((b) => b.status !== 'RETRACTED').length
  const locked = data.status !== 'LIVE' && data.status !== 'PAUSED'

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <Link to={STAFF_AUCTION_PATHS.monitor} className="inline-flex items-center gap-1 text-sm text-luna-body hover:text-luna-primary">
            <Icon name="arrow_back" className="text-base" /> Danh sách phiên đang chạy
          </Link>
          <h1 className="mt-2 text-3xl font-semibold text-luna-text sm:text-4xl">Giám sát trực tiếp phiên đấu giá</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-luna-body">
            Theo dõi trạng thái phiên và lịch sử đặt giá từ hệ thống. Khi có sự cố, xử lý qua trang hủy phiên theo quyền được cấp.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <span className="inline-flex items-center gap-2 text-sm">
            <Icon name="speed" className="text-lg text-luna-primary" />
            <span>
              <span className="block text-xs font-medium uppercase tracking-wider text-luna-body">Độ trễ engine</span>
              <span className="luna-num font-semibold text-luna-text">{data.engine_latency_ms == null ? 'Chưa có số liệu' : `${data.engine_latency_ms}ms`}</span>
            </span>
          </span>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          Mất kết nối dữ liệu trực tiếp: {error}. Đang thử lại…
        </p>
      )}

      <section
        aria-label="Phiên đang giám sát"
        className={`${auctionCard} relative flex flex-col gap-5 overflow-hidden p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between`}
      >
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-3 text-xs">
            <StatusChip status={data.status} />
            <span className="inline-flex items-center gap-1.5 text-luna-body">
              <Icon name="groups" className="text-base" /> <span className="luna-num font-semibold text-luna-text">{data.verified_bidders}</span> người tham gia đã xác minh
            </span>
          </p>
          <h2 className="mt-3 text-xl font-semibold text-luna-text sm:text-2xl">{data.session_name}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-luna-muted">
            <Icon name="location_city" className="text-base" /> {data.venue}
          </p>
          {data.status_reason && data.status !== 'LIVE' && (
            <p className={`mt-2 text-sm ${data.status === 'PAUSED' ? 'text-[#f5b94a]' : 'text-luna-danger'}`}>
              {data.status === 'PAUSED' ? 'Lý do tạm dừng: ' : data.status === 'CANCELLED' ? 'Lý do hủy: ' : ''}
              {CANCEL_REASONS.find((r) => r.value === data.status_reason)?.label ?? data.status_reason}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch lg:shrink-0">
          <div className="rounded-md bg-luna-bg px-5 py-3 text-center">
            <p className="text-xs font-medium uppercase tracking-wider text-luna-body">{data.status === 'PAUSED' ? 'Đồng hồ đang dừng' : 'Đếm ngược lô hiện tại'}</p>
            <p className={`luna-num mt-1 text-[28px] font-bold leading-none tracking-tight ${left < 60_000 && data.status === 'LIVE' ? 'text-luna-danger' : 'text-luna-primary'}`}>
              {locked ? '00:00:00' : data.status === 'PAUSED' ? '––:––:––' : clockText(left)}
            </p>
          </div>
          {/* v0.8 mục 6.8: giám sát chỉ đọc; huỷ phiên là thao tác riêng theo ngưỡng Reserve */}
          <div className="flex max-w-xs flex-col gap-2 px-1 py-1 text-xs leading-relaxed text-luna-body">
            <p className="flex items-start gap-2"><Icon name="visibility" className="text-base text-luna-primary" />Giám sát chỉ đọc: không tạm dừng, không rút bid.</p>
            <Link to={`${STAFF_AUCTION_PATHS.cancellations}?auction=${encodeURIComponent(data.auction_id)}`} className="font-semibold text-luna-danger underline">Huỷ phiên này (dưới 50 triệu tự quyết, từ 50 triệu trình Admin)</Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="lot-title" className={`${auctionCard} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="luna-num rounded-sm bg-luna-primary px-2 py-0.5 text-xs font-semibold text-luna-on-primary">Lô {lot.lot_no}</span>
              <span className="text-sm font-semibold text-luna-text">
                {data.status === 'LIVE' ? 'Đang nhận giá' : data.status === 'PAUSED' ? 'Tạm dừng nhận giá' : data.status === 'SCHEDULED' ? 'Chưa mở' : 'Đã đóng'}
              </span>
              <span className="ml-auto text-sm text-luna-body"><span className="luna-num font-semibold text-luna-text">{validBids}</span> lượt trả giá</span>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
              <div className="relative overflow-hidden rounded-md bg-luna-bg">
                <Photo url={lot.image_url} alt={lot.title} className="aspect-square w-full object-cover" />
                {data.status === 'LIVE' && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-sm bg-luna-bg/85 px-2 py-1 text-[0.6875rem] font-semibold text-luna-text">
                    <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-luna-danger" /> Trực tiếp từ sàn
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-4">
                <div>
                  <p className="text-xs text-luna-body">{lot.brand_line}</p>
                  <h3 id="lot-title" className="mt-1 text-xl font-semibold text-luna-text">
                    {lot.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-luna-muted">{lot.description}</p>
                </div>
                <dl className="grid grid-cols-1 gap-3 border-y border-luna-line py-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-luna-body">Giá khởi điểm</dt>
                    <dd className="luna-num mt-1 text-lg font-semibold tracking-tight text-luna-text">{formatDong(lot.opening_bid)}</dd>
                  </div>
                  <div className="sm:border-l sm:border-white/5 sm:pl-4">
                    <dt className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wider text-luna-body">
                      Giá cao nhất hiện tại
                      <span className="luna-num rounded-sm bg-luna-primary/15 px-1.5 py-0.5 normal-case tracking-normal text-luna-primary">+{(growth * 100).toFixed(1).replace('.', ',')}%</span>
                    </dt>
                    <dd className="luna-num mt-1 text-2xl font-bold leading-tight tracking-tight text-luna-primary">{formatDong(lot.current_price)}</dd>
                  </div>
                </dl>
                <dl className="grid grid-cols-2 gap-3">
                  <div className="flex items-start gap-2">
                    <Icon name="workspace_premium" className="text-xl text-luna-primary" />
                    <div className="min-w-0">
                      <dt className="text-xs font-medium uppercase tracking-wider text-luna-body">Người dẫn đầu</dt>
                      <dd className="mt-1 text-sm font-semibold text-luna-text">
                        {leader ? `#${leader.bidder_alias}` : '—'}
                        {lot.leader_display_name && <span className="block text-xs font-normal text-luna-primary">{lot.leader_display_name}</span>}
                      </dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-luna-body">Cọc của người dẫn đầu</dt>
                    <dd className="luna-num mt-1 text-sm font-semibold text-luna-primary">{lot.leader_deposit ? formatDong(lot.leader_deposit) : '—'}</dd>
                  </div>
                </dl>
              </div>
            </div>
            <p className="mt-5 flex items-start gap-3 rounded-md bg-luna-bg px-4 py-3 text-sm text-luna-text" aria-live="polite">
              <Icon name="gavel" className="text-xl text-luna-primary" />
              <span className="flex-1">
                {monitorAnnouncement(data.status, lot.current_price, leader?.bidder_alias ?? null, lot.bid_increment)}
              </span>
              <time className="luna-num shrink-0 text-xs text-luna-muted">{time.format(now)}</time>
            </p>
          </section>

          <BidHistory monitor={data} pollSeconds={POLL_SECONDS} />
        </div>

        <aside className="flex flex-col gap-6">
          <UpcomingLots monitor={data} />
        </aside>
      </div>

    </div>
  )
}

function clockText(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`
}

const STATUS = {
  UNSOLD: { text: 'Đã kết thúc · Không có người thắng', className: 'border-luna-line bg-white/5 text-luna-body', dot: 'bg-luna-muted' },
  SCHEDULED: { text: 'Chưa mở', className: 'border-luna-line bg-white/5 text-luna-body', dot: 'bg-luna-muted' },
  LIVE: { text: 'Live · Đang diễn ra', className: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary', dot: 'bg-luna-primary animate-pulse' },
  PAUSED: { text: 'Tạm dừng', className: 'border-[#f5b94a]/40 bg-[#f5b94a]/10 text-[#f5b94a]', dot: 'bg-[#f5b94a]' },
  CANCELLED: { text: 'Đã hủy', className: 'border-luna-danger/40 bg-luna-danger-fill text-luna-danger', dot: 'bg-luna-danger' },
  ENDED: { text: 'Đã kết thúc', className: 'border-luna-line bg-white/5 text-luna-body', dot: 'bg-luna-muted' },
} as const

function StatusChip({ status }: { status: AuctionMonitor['status'] }) {
  const s = STATUS[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-semibold ${s.className}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${s.dot}`} /> {s.text}
    </span>
  )
}

/** Làm mới danh sách phiên đang chạy */
const LIST_POLL_MS = 15_000

/** Lọc theo thời gian còn lại (phút); 0 = tất cả */
const LEFT_OPTIONS: { value: string; label: string; minutes: number }[] = [
  { value: '', label: 'Tất cả', minutes: 0 },
  { value: '15m', label: 'Dưới 15 phút', minutes: 15 },
  { value: '1h', label: 'Dưới 1 giờ', minutes: 60 },
  { value: '24h', label: 'Dưới 24 giờ', minutes: 24 * 60 },
]

const SORTS: { value: string; label: string; cmp: (a: LiveSession, b: LiveSession) => number }[] = [
  { value: '', label: 'Sắp kết thúc trước', cmp: (a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at) },
  { value: 'price', label: 'Giá hiện tại cao nhất', cmp: (a, b) => b.current_price - a.current_price },
  { value: 'bids', label: 'Nhiều lượt bid nhất', cmp: (a, b) => b.bid_count - a.bid_count },
]

const fieldCls = 'h-10 rounded-md border border-luna-line bg-luna-bg px-3 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none'

/** Bỏ dấu tiếng Việt để tìm "dong ho" vẫn ra "Đồng hồ" */
const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

/**
 * Chưa chọn phiên: danh sách mọi phiên đang chạy, có bộ lọc (tìm tên/mã, danh mục, thời gian còn lại, chưa có lượt bid)
 * và sắp xếp. Bộ lọc lưu trên URL nên mở một phiên rồi quay lại vẫn giữ nguyên. Tự làm mới 15 giây, có chế độ toàn màn hình.
 */
function SessionPicker() {
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState<AuctionOpsDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  const boardRef = useRef<HTMLElement>(null)

  const q = params.get('q') ?? ''
  const category = params.get('cat') ?? ''
  const left = params.get('left') ?? ''
  const noBids = params.get('nobid') === '1'
  const sort = params.get('sort') ?? ''

  function update(next: Record<string, string>) {
    setParams((cur) => {
      const out = new URLSearchParams(cur)
      for (const [k, v] of Object.entries(next)) {
        if (v) out.set(k, v)
        else out.delete(k)
      }
      return out
    }, { replace: true })
  }

  useEffect(() => {
    let active = true
    staffAuctionService
      .getAuctionOpsDashboard({ range: 'TODAY' })
      .then((res) => {
        if (!active) return
        setData(res)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), LIST_POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === boardRef.current && boardRef.current != null)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void boardRef.current?.requestFullscreen?.().catch(() => setFullscreen((f) => !f))
  }

  const all = data?.live_sessions ?? []
  const leftMinutes = LEFT_OPTIONS.find((o) => o.value === left)?.minutes ?? 0
  const needle = fold(q.trim())
  const sessions = all
    .filter((s) => !needle || fold(s.title).includes(needle) || fold(s.auction_id).includes(needle))
    .filter((s) => !category || s.category === category)
    .filter((s) => !leftMinutes || Date.parse(s.ends_at) - now <= leftMinutes * 60_000)
    .filter((s) => !noBids || s.bid_count === 0)
    .sort((SORTS.find((o) => o.value === sort) ?? SORTS[0]).cmp)
  const filtered = !!(q || category || left || noBids)

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Giám sát phiên</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-luna-body">
            Chọn một phiên đang diễn ra để theo dõi trạng thái và lịch sử đặt giá. Danh sách tự làm mới mỗi 15 giây.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((t) => t + 1)}
          className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary lg:self-auto"
        >
          <Icon name="sync" className="text-lg!" /> Tải lại
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          Không tải được danh sách phiên. {error}
        </p>
      )}

      <section
        ref={boardRef}
        aria-labelledby="live-title"
        className={`${auctionCard} overflow-hidden ${fullscreen ? 'overflow-y-auto rounded-none border-0 bg-luna-bg p-6' : ''}`}
      >
        <div className="flex flex-col gap-4 border-b border-luna-line px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 id="live-title" className="flex items-center gap-2 text-xl font-semibold text-luna-text">
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-luna-primary motion-safe:animate-pulse" />
                Phiên đang diễn ra
              </h2>
              <p className="mt-1 text-sm text-luna-body" aria-live="polite">
                {data ? (
                  <>
                    <span className="luna-num font-semibold text-luna-text">{sessions.length}</span>
                    {filtered && <> / <span className="luna-num">{all.length}</span></>} phiên
                  </>
                ) : 'Đang tải…'}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-pressed={fullscreen}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-luna-line px-3 text-sm text-luna-text transition-colors hover:border-luna-primary/40 hover:text-luna-primary"
            >
              <Icon name={fullscreen ? 'fullscreen_exit' : 'fullscreen'} className="text-lg" />
              {fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            </button>
          </div>

          <div role="search" aria-label="Lọc phiên đang diễn ra" className="flex flex-col gap-3">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <label className="relative flex items-center">
                <span className="sr-only">Tìm theo tên hoặc mã phiên</span>
                <Icon name="search" className="pointer-events-none absolute left-3 text-lg text-luna-muted" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => update({ q: e.target.value })}
                  placeholder="Tìm tên hoặc mã phiên (AUC-…)"
                  className={`${fieldCls} w-full pl-10`}
                />
              </label>
              <label className="relative flex items-center">
                <span className="sr-only">Lọc theo danh mục</span>
                <select value={category} onChange={(e) => update({ cat: e.target.value })} className={`${fieldCls} w-full appearance-none pr-8`}>
                  <option value="">Tất cả danh mục</option>
                  {data?.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <Icon name="expand_more" className="pointer-events-none absolute right-2 text-lg text-luna-muted" />
              </label>
              <label className="relative flex items-center">
                <span className="sr-only">Sắp xếp</span>
                <select value={sort} onChange={(e) => update({ sort: e.target.value })} className={`${fieldCls} w-full appearance-none pr-8`}>
                  {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
                <Icon name="expand_more" className="pointer-events-none absolute right-2 text-lg text-luna-muted" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Thời gian còn lại" className="inline-flex flex-wrap rounded-lg border border-luna-line bg-luna-bg p-1">
                {LEFT_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={left === o.value}
                    onClick={() => update({ left: o.value })}
                    className={`min-h-8 rounded-md px-3 text-sm font-semibold transition ${left === o.value ? 'bg-luna-card text-luna-text' : 'text-luna-muted hover:text-luna-text'}`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <Toggle label="Chưa có lượt bid" icon="money_off" on={noBids} onChange={(v) => update({ nobid: v ? '1' : '' })} />
              {filtered && (
                <button
                  type="button"
                  onClick={() => update({ q: '', cat: '', left: '', nobid: '' })}
                  className="inline-flex min-h-8 items-center gap-1 px-2 text-sm font-semibold text-luna-primary hover:underline"
                >
                  <Icon name="filter_alt_off" className="text-base" /> Xoá bộ lọc
                </button>
              )}
            </div>
          </div>
        </div>

        {!data && !error ? (
          <div className="flex flex-col gap-px">
            {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-16 animate-pulse bg-white/[0.02]" />)}
          </div>
        ) : (
          data && (
            <LiveSessionTable
              sessions={sessions}
              now={now}
              emptyText={filtered ? 'Không có phiên nào khớp bộ lọc. Thử bỏ bớt điều kiện.' : undefined}
            />
          )
        )}

        {data?.anti_snipe && (
          <p className="flex items-start gap-2 border-t border-luna-line px-5 py-3 text-xs text-luna-body">
            <Icon name="info" className="mt-px text-base text-luna-muted" />
            Hệ thống tự gia hạn <span className="luna-num font-semibold text-luna-text">{data.anti_snipe.extend_minutes}</span> phút khi có lượt đặt giá trong{' '}
            <span className="luna-num font-semibold text-luna-text">{Math.round(data.anti_snipe.window_seconds / 60)}</span> phút cuối, không giới hạn số lần.
          </p>
        )}
      </section>
    </div>
  )
}

function Toggle({ label, icon, on, onChange }: { label: string; icon: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition ${
        on ? 'border-luna-primary/50 bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'
      }`}
    >
      <Icon name={icon} className="text-base" /> {label}
    </button>
  )
}
