import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { Photo } from '../review/ReviewGallery'
import { getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import type { AuctionOpsDashboard, BidAnomaly, LiveSession, LiveSessionFlag, UrgentAppraisal } from '../../../types/staffAuction'
import { formatDong, pad2 } from '../../../utils/format'
import { STAFF_AUCTION_PATHS, staffAuctionMonitorPath, staffAuctionPricingPath } from '../../../utils/staffPaths'
import { auctionCard, auctionGhostButton } from './auctionOpsStyles'

/** Dưới mốc này đồng hồ đếm ngược chuyển màu cảnh báo */
const ENDING_SOON_MS = 15 * 60_000

const FLAG_LABEL: Record<LiveSessionFlag, { text: string; className: string }> = {
  EARLY_END: { text: 'Kết thúc sớm', className: 'bg-luna-danger-fill text-luna-danger' },
  EXCLUSIVE: { text: 'Soi đặc quyền', className: 'bg-luna-primary/10 text-luna-primary' },
}

const decimal1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

/** 2_800_000_000 → "2,8 tỷ", 850_000_000 → "850 tr" */
function shortMoney(n: number) {
  return n >= 1e9 ? `${decimal1.format(n / 1e9)} tỷ` : `${decimal1.format(n / 1e6)} tr`
}

function countdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  return `${pad2(Math.floor(total / 3600))}:${pad2(Math.floor((total % 3600) / 60))}:${pad2(total % 60)}`
}

function waited(fromIso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(fromIso)) / 60_000))
  if (minutes < 60) return `${minutes} phút`
  return `${Math.floor(minutes / 60)} giờ ${pad2(minutes % 60)} phút`
}

/** Dòng thông tin phụ của phiên: người dẫn đầu, xác thực, nhịp đặt giá… */
function SessionMeta({ session }: { session: LiveSession }) {
  const parts: { icon: string; text: string; strong?: string }[] = []
  if (session.leader_alias) {
    parts.push({ icon: 'workspace_premium', text: 'Dẫn đầu:', strong: session.leader_tier ? `${session.leader_tier} (${session.leader_alias})` : session.leader_alias })
  }
  if (session.bid_increment) parts.push({ icon: 'stairs', text: 'Bước giá:', strong: `+${shortMoney(session.bid_increment)}` })
  if (session.deposit) parts.push({ icon: 'account_balance_wallet', text: 'Cọc bảo chứng:', strong: shortMoney(session.deposit) })
  if (session.verified_by) parts.push({ icon: 'verified', text: `Kiểm định ${session.verified_by}` })
  if (session.bids_per_minute) {
    parts.push({ icon: 'local_fire_department', text: 'Tần suất trả giá cao:', strong: `${decimal1.format(session.bids_per_minute)} lượt/phút` })
  }
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-luna-muted">
      {parts.map((p) => (
        <li key={p.icon} className="inline-flex items-center gap-1.5">
          <Icon name={p.icon} className="text-base text-luna-primary" />
          {p.text}
          {p.strong && <b className="font-semibold text-luna-text">{p.strong}</b>}
        </li>
      ))}
    </ul>
  )
}

/** Một phiên đang chạy trong danh sách giám sát */
export function LiveSessionRow({ session, now }: { session: LiveSession; now: number }) {
  const left = Date.parse(session.ends_at) - now
  const ended = left <= 0
  const urgent = !ended && left <= ENDING_SOON_MS
  const flag = session.flag && FLAG_LABEL[session.flag]
  const accent = session.flag === 'EARLY_END' ? 'before:bg-luna-danger' : session.priority ? 'before:bg-luna-primary' : 'before:bg-transparent'

  return (
    <article
      className={`${auctionCard} relative flex flex-col gap-4 overflow-hidden p-4 before:absolute before:inset-y-0 before:left-0 before:w-1 sm:flex-row sm:p-5 ${accent}`}
    >
      <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-xl bg-luna-bg sm:h-24 sm:w-24">
        <Photo url={session.image_url} alt={session.title} className="size-full object-cover" />
        <span className="absolute bottom-1.5 left-1.5 rounded bg-luna-bg/85 px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-luna-text">
          {session.bid_count} lượt
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-bold ${flag ? `uppercase ${flag.className}` : 'bg-luna-card text-luna-body'}`}>
              {flag ? flag.text : session.category}
            </span>
            <h3 className="mt-1.5 truncate text-lg font-bold text-luna-text" title={session.title}>
              {session.title}
            </h3>
          </div>
          <div className="shrink-0 md:text-right">
            <p className="text-xs text-luna-muted">Giá cao nhất hiện thời</p>
            <p className="text-xl font-bold tabular-nums text-luna-primary sm:text-2xl">{formatDong(session.current_price)}</p>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SessionMeta session={session} />
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold tabular-nums ${
                urgent ? 'bg-luna-danger-fill text-luna-danger' : 'bg-luna-card text-luna-text'
              }`}
              title="Thời gian còn lại"
            >
              <Icon name={urgent ? 'timer' : 'schedule'} className="text-base" />
              {ended ? 'Đang chốt' : countdown(left)}
            </span>
            <Link to={staffAuctionMonitorPath(session.auction_id)} className={auctionGhostButton}>
              Giám sát
            </Link>
            <Link
              to={`${STAFF_AUCTION_PATHS.sessions}?auction=${encodeURIComponent(session.auction_id)}`}
              aria-label={`Cấu hình phiên ${session.title}`}
              title="Cấu hình phiên"
              className={`${auctionGhostButton} w-10 px-0!`}
            >
              <Icon name="tune" className="text-lg" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
}

/** Ký gửi cần thẩm định gấp */
export function AppraisalPanel({ items, total, now }: { items: UrgentAppraisal[] | undefined; total: number; now: number }) {
  return (
    <section aria-labelledby="urgent-appraisal" className={`${auctionCard} flex flex-col gap-4 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="urgent-appraisal" className="flex items-start gap-3 text-xl font-bold text-luna-text">
          <Icon name="assignment_late" className="mt-0.5 text-2xl text-luna-primary" />
          Ký gửi cần thẩm định gấp
        </h2>
        {items && (
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-luna-danger-fill text-xs font-bold text-luna-danger">{items.length}</span>
        )}
      </div>

      {!items && <div className="h-48 animate-pulse rounded-xl bg-luna-bg/70" />}
      {items?.length === 0 && <p className="text-sm text-luna-muted">Không có hồ sơ nào cần định giá gấp.</p>}
      <ul className="flex flex-col gap-3">
        {items?.map((item) => (
          <li key={item.consignment_id} className="flex gap-3 rounded-xl bg-luna-bg/70 p-3">
            <Photo url={item.image_url} alt={item.title} className="size-16 shrink-0 rounded-lg object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate font-bold text-luna-text" title={item.title}>
                  {item.title}
                </p>
                <span className={`shrink-0 text-xs tabular-nums ${item.vip ? 'font-semibold text-luna-primary' : 'text-luna-muted'}`}>
                  {waited(item.submitted_at, now)}
                </span>
              </div>
              <p className="truncate text-sm text-luna-muted">
                Chủ sở hữu: {item.owner_name}
                {item.owner_tier && ` (${item.owner_tier})`}
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold tabular-nums text-luna-text">
                  {shortMoney(item.estimate_low)} – {shortMoney(item.estimate_high)}
                </span>
                <Link
                  to={staffAuctionPricingPath(item.consignment_id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                    item.vip ? 'bg-luna-primary text-luna-on-primary hover:bg-luna-primary-hover' : 'bg-luna-card text-luna-text hover:text-luna-primary'
                  }`}
                >
                  Duyệt giá
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <Link to={STAFF_AUCTION_PATHS.consignments} className={`${auctionGhostButton} w-full`}>
        Mở hàng đợi đầy đủ ({total} hiện vật)
      </Link>
    </section>
  )
}

/** Cảnh báo bước giá bất thường do hệ thống giám sát gửi lên */
export function AnomalyPanel({
  anomaly,
  engine,
  onChange,
}: {
  anomaly: BidAnomaly | null
  engine: AuctionOpsDashboard['guard_engine'] | undefined
  onChange: (next: BidAnomaly) => void
}) {
  const [pausing, setPausing] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<'pause' | 'otp' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(kind: 'pause' | 'otp') {
    if (!anomaly) return
    setBusy(kind)
    setError(null)
    try {
      const next =
        kind === 'pause'
          ? await staffAuctionService.pauseAuction(anomaly.auction_id, reason.trim())
          : await staffAuctionService.requestBidderOtp(anomaly.auction_id)
      onChange(next)
      setPausing(false)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  function submitPause(e: FormEvent) {
    e.preventDefault()
    void run('pause')
  }

  return (
    <section
      aria-labelledby="bid-anomaly"
      className="flex flex-col gap-4 rounded-2xl border border-luna-danger/15 bg-[linear-gradient(160deg,#2a1520_0%,#061b2a_45%)] p-5"
    >
      <h2 id="bid-anomaly" className="flex items-start gap-3 text-xl font-bold text-luna-text">
        <Icon name="report" className="mt-0.5 text-2xl text-luna-danger" />
        Cảnh báo bước giá bất thường
      </h2>

      {!anomaly ? (
        <p className="text-sm text-luna-muted">Chưa ghi nhận phiên nào có bước giá vượt biên độ cho phép.</p>
      ) : (
        <>
          <p className="text-sm leading-6 text-luna-body">
            Hệ thống giám sát ghi nhận 01 phiên tăng vọt ngoài biên độ, cần thẩm vấn tín dụng người trả giá.
          </p>
          <div className="flex flex-col gap-3 rounded-xl bg-luna-bg/80 p-4">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-luna-danger">
              <span aria-hidden className="size-2 animate-pulse rounded-full bg-luna-danger" />
              Biên độ đột biến (+{Math.round(anomaly.spike_ratio * 100)}%)
            </p>
            <p className="text-base font-bold text-luna-text">{anomaly.title}</p>
            <p className="flex items-center justify-between gap-2 text-sm text-luna-body">
              <span>
                Từ: <b className="tabular-nums text-luna-text">{shortMoney(anomaly.price_from)}</b>
              </span>
              <Icon name="trending_up" className="text-lg text-luna-danger" />
              <span>
                Lên: <b className="tabular-nums text-luna-danger">{shortMoney(anomaly.price_to)}</b>
              </span>
            </p>
            <p className="rounded-lg bg-white/[0.03] p-3 text-sm leading-6 text-luna-muted">
              Tài khoản trả giá: <b className="text-luna-text">{anomaly.bidder_alias}</b> — {anomaly.bidder_note}
            </p>

            {anomaly.status === 'PAUSED' && (
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-luna-primary">
                <Icon name="pause_circle" className="text-lg" /> Phiên đã tạm dừng, chờ xử lý tiếp.
              </p>
            )}
            {anomaly.status === 'OTP_REQUESTED' && (
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-luna-primary">
                <Icon name="sms" className="text-lg" /> Đã gửi yêu cầu xác thực OTP tới người trả giá.
              </p>
            )}

            {pausing ? (
              <form onSubmit={submitPause} className="flex flex-col gap-2">
                <label htmlFor="pause-reason" className="text-sm font-semibold text-luna-text">
                  Lý do tạm dừng
                </label>
                <textarea
                  id="pause-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={300}
                  rows={2}
                  required
                  placeholder="Vd. Nghi ngờ đặt giá ảo, chờ xác minh tín dụng"
                  className="rounded-lg border border-white/10 bg-luna-surface px-3 py-2 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-danger/60 focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy != null || !reason.trim()}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-luna-danger px-3 text-sm font-bold text-luna-danger-fill transition hover:bg-luna-danger/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy === 'pause' ? 'Đang dừng…' : 'Xác nhận tạm dừng'}
                  </button>
                  <button type="button" onClick={() => setPausing(false)} className={auctionGhostButton}>
                    Hủy
                  </button>
                </div>
              </form>
            ) : (
              anomaly.status !== 'PAUSED' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPausing(true)}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-luna-danger/40 bg-luna-danger-fill px-3 text-sm font-semibold text-luna-danger transition hover:border-luna-danger"
                  >
                    <Icon name="pause_circle" className="text-lg" /> Tạm dừng phiên
                  </button>
                  <button
                    type="button"
                    disabled={busy != null || anomaly.status === 'OTP_REQUESTED'}
                    onClick={() => void run('otp')}
                    className={`${auctionGhostButton} flex-1`}
                  >
                    {busy === 'otp' ? 'Đang gửi…' : 'Xác thực OTP'}
                  </button>
                </div>
              )
            )}
            {error && (
              <p role="alert" className="text-sm text-luna-danger">
                {error}
              </p>
            )}
          </div>
        </>
      )}

      {engine && (
        <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-luna-muted">
          <span>
            Bộ giám sát: {engine.name} · {engine.healthy ? 'Hoạt động' : 'Mất kết nối'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className={`size-1.5 rounded-full ${engine.healthy ? 'bg-luna-primary' : 'bg-luna-danger'}`} />
            {engine.socket_latency_ms === 0 ? 'Không có độ trễ socket' : `Độ trễ socket ${engine.socket_latency_ms}ms`}
          </span>
        </p>
      )}
    </section>
  )
}
