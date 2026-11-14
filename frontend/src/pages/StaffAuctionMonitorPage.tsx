import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Photo } from '../components/staff/ReviewGallery'
import { RejectReviewDialog } from '../components/staff/RejectReviewDialog'
import { LiveSessionRow } from '../components/staff-auction/AuctionOpsPanels'
import { auctionCard, auctionGhostButton } from '../components/staff-auction/auctionOpsStyles'
import { BidHistory, CancelPanel, InterventionPanel, UpcomingLots } from '../components/staff-auction/MonitorPanels'
import { CANCEL_REASONS } from '../components/staff-auction/monitorConfig'
import { useNow } from '../hooks/useNow'
import { getErrorMessage } from '../services/apiError'
import { staffAuctionService } from '../services/staffAuctionService'
import type { AuctionMonitor, CancelReasonCode, LiveSession } from '../types/staffAuction'
import { formatDong, pad2 } from '../utils/format'
import { STAFF_AUCTION_PATHS } from '../utils/staffPaths'

/** Phiên đang chạy thay đổi từng giây nên kéo dữ liệu thường xuyên */
const POLL_SECONDS = 3
/** Mỗi 10 giây không có giá mới là một tiếng búa; tiếng thứ ba thì chốt */
const HAMMER_STEP_MS = 10_000
const HAMMER_LABEL = ['', 'thứ nhất', 'thứ hai', 'thứ ba']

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
  const [pauseOpen, setPauseOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pauseError, setPauseError] = useState<string | null>(null)
  const cancelRef = useRef<HTMLSelectElement>(null)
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

  const finished = data?.status === 'CANCELLED' || data?.status === 'ENDED'

  useEffect(() => {
    if (finished) return
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_SECONDS * 1000)
    return () => window.clearInterval(id)
  }, [finished])

  /** Thao tác can thiệp: cập nhật ngay bằng dữ liệu server trả về; lỗi để panel gọi tự hiển thị */
  const act = useCallback(async (run: () => Promise<AuctionMonitor>) => {
    setData(await run())
  }, [])

  async function pause(reason: string) {
    setBusy(true)
    setPauseError(null)
    try {
      setData(await staffAuctionService.suspendAuction(auctionId, reason))
      setPauseOpen(false)
    } catch (cause) {
      setPauseError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function resume() {
    setBusy(true)
    setPauseError(null)
    try {
      setData(await staffAuctionService.resumeAuction(auctionId))
    } catch (cause) {
      setPauseError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  function goCancel() {
    cancelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    cancelRef.current?.focus({ preventScroll: true })
  }

  if (!data) {
    return error ? (
      <section className={`${auctionCard} p-6`}>
        <h1 className="bm-ui-title text-2xl text-stone-50">Không mở được phiên</h1>
        <p className="mt-2 text-sm text-red-300">{error}</p>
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
  const hammer = data.status === 'LIVE' && leader ? Math.min(3, Math.floor((now - Date.parse(leader.at)) / HAMMER_STEP_MS)) : 0
  const validBids = data.bids.filter((b) => b.status !== 'RETRACTED').length
  const locked = data.status !== 'LIVE' && data.status !== 'PAUSED'

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em]">
            <Link to={STAFF_AUCTION_PATHS.monitor} className="text-stone-400 hover:text-stone-200">
              Điều hành phiên
            </Link>
            <span className="text-stone-600">/</span>
            <span className="text-amber-300">Giám sát an ninh phiên</span>
          </nav>
          <h1 className="bm-ui-title mt-2 text-[1.75rem] text-stone-50 sm:text-[2.25rem]">Giám sát trực tiếp phiên đấu giá</h1>
          <p className="mt-1 max-w-2xl text-base text-stone-300">
            Theo dõi luồng đặt giá thời gian thực, quản lý ngoại lệ bảo mật và can thiệp khẩn cấp (tạm dừng / hủy phiên) khi có sự cố kỹ thuật hoặc tranh chấp pháp lý.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <span className="inline-flex items-center gap-2 rounded-xl border border-white/5 bg-[#061b2a] px-4 py-2.5 text-sm">
            <Icon name="speed" className="text-lg text-amber-300" />
            <span>
              <span className="block text-[0.6875rem] font-bold uppercase tracking-wider text-stone-400">Độ trễ engine</span>
              <span className="font-semibold tabular-nums text-stone-100">{data.engine_latency_ms}ms</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-xl border border-white/5 bg-[#061b2a] px-4 py-2.5 text-sm">
            <Icon name="verified_user" className="text-lg text-amber-300" />
            <span>
              <span className="block text-[0.6875rem] font-bold uppercase tracking-wider text-stone-400">Ký số pháp lý</span>
              <span className={`font-semibold ${data.ledger_signed ? 'text-amber-300' : 'text-red-400'}`}>{data.ledger_signed ? 'Đang hoạt động' : 'Gián đoạn'}</span>
            </span>
          </span>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
          Mất kết nối dữ liệu trực tiếp: {error}. Đang thử lại…
        </p>
      )}

      <section
        aria-label="Phiên đang giám sát"
        className={`${auctionCard} relative flex flex-col gap-5 overflow-hidden p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between`}
      >
        <span aria-hidden className={`absolute inset-y-0 left-0 w-1 ${data.status === 'LIVE' ? 'bg-amber-300' : data.status === 'PAUSED' ? 'bg-[#f5b94a]' : 'bg-red-400'}`} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-3 text-xs">
            <StatusChip status={data.status} />
            <span className="inline-flex items-center gap-1.5 text-stone-400">
              <Icon name="groups" className="text-base" /> {data.verified_bidders} người tham gia đã xác minh
            </span>
          </p>
          <h2 className="mt-3 text-2xl font-bold text-stone-50 sm:text-[1.75rem]">{data.session_name}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-400">
            <Icon name="location_city" className="text-base" /> {data.venue}
          </p>
          {data.status_reason && data.status !== 'LIVE' && (
            <p className={`mt-2 text-sm ${data.status === 'PAUSED' ? 'text-[#f5b94a]' : 'text-red-300'}`}>
              {data.status === 'PAUSED' ? 'Lý do tạm dừng: ' : data.status === 'CANCELLED' ? 'Lý do hủy: ' : ''}
              {CANCEL_REASONS.find((r) => r.value === data.status_reason)?.label ?? data.status_reason}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch lg:shrink-0">
          <div className="rounded-xl bg-[#03111c] px-5 py-3 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-400">{data.status === 'PAUSED' ? 'Đồng hồ đang dừng' : 'Đếm ngược lô hiện tại'}</p>
            <p className={`mt-1 text-3xl font-bold tabular-nums ${left < 60_000 && data.status === 'LIVE' ? 'text-red-400' : 'text-amber-300'}`}>
              {locked ? '00:00:00' : data.status === 'PAUSED' ? '––:––:––' : clockText(left)}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-col lg:flex-row">
            {data.status === 'PAUSED' ? (
              <button type="button" onClick={() => void resume()} disabled={busy} className={`${auctionGhostButton} min-h-14 flex-col items-start gap-0 text-left`}>
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="play_circle" className="text-lg text-amber-300" /> Tiếp tục phiên
                </span>
                <span className="text-[0.6875rem] font-normal text-stone-400">Mở lại nhận giá, bù thời gian</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPauseOpen(true)}
                disabled={busy || locked}
                className={`${auctionGhostButton} min-h-14 flex-col items-start gap-0 text-left`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="pause_circle" className="text-lg" /> Tạm dừng phiên
                </span>
                <span className="text-[0.6875rem] font-normal text-stone-400">Khóa nhận giá để xử lý sự cố</span>
              </button>
            )}
            <button
              type="button"
              onClick={goCancel}
              disabled={locked}
              className="inline-flex min-h-14 flex-col items-start justify-center rounded-lg bg-red-500/90 px-4 text-left text-sm font-bold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-1.5 uppercase">
                <Icon name="report" className="text-lg" /> Hủy phiên khẩn cấp
              </span>
              <span className="text-[0.6875rem] font-normal text-red-100">Hoàn cọc toàn bộ người tham gia</span>
            </button>
          </div>
        </div>
        {pauseError && !pauseOpen && (
          <p role="alert" className="text-sm text-red-400 lg:absolute lg:bottom-2 lg:right-6">
            {pauseError}
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="lot-title" className={`${auctionCard} p-5 sm:p-6`}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-md bg-amber-300 px-2.5 py-1 text-xs font-bold text-amber-950">Lô {pad2(lot.lot_no)}</span>
              <span className="text-sm font-bold uppercase tracking-wider text-stone-200">
                {data.status === 'LIVE' ? 'Đang gõ búa trực diện' : data.status === 'PAUSED' ? 'Tạm dừng nhận giá' : 'Đã đóng'}
              </span>
              <span className="ml-auto text-xs text-stone-400">{validBids} lượt trả giá</span>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
              <div className="relative overflow-hidden rounded-xl bg-[#03111c]">
                <Photo url={lot.image_url} alt={lot.title} className="aspect-square w-full object-cover" />
                {data.status === 'LIVE' && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded bg-[#03111c]/85 px-2 py-1 text-[0.6875rem] font-semibold text-stone-100">
                    <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-red-400" /> Trực tiếp từ sàn
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-stone-400">{lot.brand_line}</p>
                  <h3 id="lot-title" className="mt-1 text-xl font-bold text-stone-50">
                    {lot.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm text-stone-400">{lot.description}</p>
                </div>
                <dl className="grid grid-cols-1 gap-3 rounded-xl bg-[#03111c]/70 p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wider text-stone-400">Giá khởi điểm</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums text-stone-100">{formatDong(lot.opening_bid)}</dd>
                  </div>
                  <div className="sm:border-l sm:border-white/5 sm:pl-4">
                    <dt className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-400">
                      Giá cao nhất hiện tại
                      <span className="rounded bg-amber-300/15 px-1.5 py-0.5 normal-case tracking-normal text-amber-300">+{(growth * 100).toFixed(1).replace('.', ',')}%</span>
                    </dt>
                    <dd className="mt-1 text-2xl font-bold tabular-nums text-amber-300">{formatDong(lot.current_price)}</dd>
                  </div>
                </dl>
                <dl className="grid grid-cols-2 gap-3 rounded-xl bg-[#03111c]/70 p-4">
                  <div className="flex items-start gap-2">
                    <Icon name="workspace_premium" className="text-xl text-amber-300" />
                    <div className="min-w-0">
                      <dt className="text-xs font-bold uppercase tracking-wider text-stone-400">Người dẫn đầu</dt>
                      <dd className="mt-1 text-sm font-bold text-stone-100">
                        {leader ? `#${leader.bidder_alias}` : '—'}
                        {lot.leader_display_name && <span className="block text-xs font-normal text-amber-300">{lot.leader_display_name}</span>}
                      </dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wider text-stone-400">Ký quỹ bảo chứng</dt>
                    <dd className="mt-1 text-sm font-bold tabular-nums text-amber-300">{lot.leader_deposit ? formatDong(lot.leader_deposit) : '—'}</dd>
                  </div>
                </dl>
              </div>
            </div>
            <p className="mt-5 flex items-start gap-3 rounded-xl bg-[#03111c] px-4 py-3 text-sm text-stone-200" aria-live="polite">
              <Icon name="gavel" className="text-xl text-amber-300" />
              <span className="flex-1">
                {data.status === 'ENDED' && leader
                  ? `Đã gõ búa chốt ${formatDong(lot.current_price)} cho #${leader.bidder_alias}.`
                  : data.status === 'CANCELLED'
                    ? 'Phiên đã hủy. Tiền ký quỹ đang được hoàn trả cho toàn bộ người tham gia.'
                    : data.status === 'PAUSED'
                      ? 'Phiên đang tạm dừng, không nhận lượt đặt giá mới.'
                      : hammer > 0 && leader
                        ? `Tiếng búa lần ${HAMMER_LABEL[hammer]}: ${formatDong(lot.current_price)} thuộc về #${leader.bidder_alias}. Chưa có giá phản hồi.`
                        : leader
                          ? `Giá mới ${formatDong(lot.current_price)} từ #${leader.bidder_alias}. Bước giá kế tiếp: ${formatDong(lot.current_price + lot.bid_increment)}.`
                          : 'Chưa có lượt đặt giá.'}
              </span>
              <time className="shrink-0 text-xs tabular-nums text-stone-400">{time.format(now)}</time>
            </p>
          </section>

          <BidHistory monitor={data} pollSeconds={POLL_SECONDS} />
        </div>

        <aside className="flex flex-col gap-6">
          <InterventionPanel
            monitor={data}
            disabled={locked}
            onRetract={(bidId, reason) => act(() => staffAuctionService.retractBid(auctionId, bidId, reason))}
            onSuspendBidder={(alias, reason) => act(() => staffAuctionService.suspendBidder(auctionId, alias, reason))}
          />
          <CancelPanel
            disabled={locked}
            focusRef={cancelRef}
            onCancel={(reason: CancelReasonCode, otp: string) => act(() => staffAuctionService.cancelAuction(auctionId, { reason_code: reason, otp }))}
          />
          <UpcomingLots monitor={data} />
        </aside>
      </div>

      {pauseOpen && (
        <RejectReviewDialog
          busy={busy}
          error={pauseError}
          onCancel={() => {
            setPauseOpen(false)
            setPauseError(null)
          }}
          onConfirm={(reason) => void pause(reason)}
          title="Tạm dừng phiên"
          description="Phiên ngừng nhận giá ngay, đồng hồ lô được giữ nguyên và bù lại khi mở tiếp. Người tham gia nhận thông báo tạm dừng."
          label="Lý do tạm dừng"
          placeholder="Ví dụ: Kiểm tra sự cố kết nối của kênh đặt giá tại sàn…"
          requiredMessage="Vui lòng nhập lý do tạm dừng."
          submitLabel="Tạm dừng phiên"
          tone="primary"
        />
      )}
    </div>
  )
}

function clockText(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`
}

const STATUS = {
  LIVE: { text: 'Live · Đang diễn ra', className: 'border-amber-300/40 bg-amber-300/10 text-amber-300', dot: 'bg-amber-300 animate-pulse' },
  PAUSED: { text: 'Tạm dừng', className: 'border-[#f5b94a]/40 bg-[#f5b94a]/10 text-[#f5b94a]', dot: 'bg-[#f5b94a]' },
  CANCELLED: { text: 'Đã hủy', className: 'border-red-400/40 bg-red-900 text-red-300', dot: 'bg-red-400' },
  ENDED: { text: 'Đã kết thúc', className: 'border-stone-700 bg-white/5 text-stone-300', dot: 'bg-stone-400' },
} as const

function StatusChip({ status }: { status: AuctionMonitor['status'] }) {
  const s = STATUS[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-bold uppercase ${s.className}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${s.dot}`} /> {s.text}
    </span>
  )
}

/** Chưa chọn phiên: liệt kê các phiên đang chạy để mở giám sát */
function SessionPicker() {
  const now = useNow()
  const [sessions, setSessions] = useState<LiveSession[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    staffAuctionService
      .getAuctionOpsDashboard({ range: 'TODAY' })
      .then((res) => active && setSessions([...res.live_sessions].sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at))))
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [])
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-stone-50 sm:text-[2.5rem]">Giám sát & Hủy phiên</h1>
        <p className="mt-1 max-w-2xl text-base text-stone-300">Chọn một phiên đang diễn ra để theo dõi luồng đặt giá và can thiệp khi cần.</p>
      </header>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!sessions && !error && <div className={`${auctionCard} h-40 animate-pulse`} />}
      {sessions?.length === 0 && <p className={`${auctionCard} p-6 text-stone-400`}>Hiện không có phiên nào đang chạy.</p>}
      {sessions?.map((s) => (
        <LiveSessionRow key={s.auction_id} session={s} now={now} />
      ))}
    </div>
  )
}
