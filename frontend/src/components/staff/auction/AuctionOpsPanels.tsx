import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { Photo } from '../review/ReviewGallery'
import type { AuctionOpsDashboard, BidAnomaly, BidAnomalyRule, LiveSession, LiveSessionFlag, UrgentAppraisal } from '../../../types/staffAuction'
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
  if (n < 1e6) return formatDong(n)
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

// Cột thao tác rộng cố định: để "auto" thì dòng tiêu đề (cột trống) và dòng dữ liệu (có nút) chia cột khác nhau, tiêu đề bị lệch
const COLS = 'lg:grid lg:grid-cols-[minmax(0,2.6fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1fr)_11.5rem] lg:items-center lg:gap-4'

/**
 * Bảng giám sát các phiên đang chạy: mỗi phiên một dòng, xếp theo giờ kết thúc gần nhất.
 * Cột cố định để nhìn dọc so được giá, lượt trả giá và thời gian còn lại giữa các phiên.
 */
export function LiveSessionTable({ sessions, now, emptyText = 'Hiện không có phiên nào đang chạy.' }: { sessions: LiveSession[]; now: number; emptyText?: string }) {
  if (sessions.length === 0) {
    return <p className="px-5 py-10 text-center text-sm text-luna-body">{emptyText}</p>
  }
  return (
    <div role="table" aria-label="Phiên đang diễn ra">
      <div role="row" className={`hidden border-b border-luna-line px-5 py-2.5 text-xs font-medium uppercase tracking-wider text-luna-body ${COLS}`}>
        <span role="columnheader">Phiên</span>
        <span role="columnheader" className="text-center">Giá hiện tại</span>
        <span role="columnheader" className="text-center">Lượt bid</span>
        <span role="columnheader" className="text-center">Còn lại</span>
        <span role="columnheader" className="sr-only">Thao tác</span>
      </div>
      <div role="rowgroup" className="divide-y divide-luna-line">
        {sessions.map((s) => (
          <LiveSessionLine key={s.auction_id} session={s} now={now} />
        ))}
      </div>
    </div>
  )
}

function LiveSessionLine({ session: s, now }: { session: LiveSession; now: number }) {
  const left = Date.parse(s.ends_at) - now
  const ended = left <= 0
  const urgent = !ended && left <= ENDING_SOON_MS
  const flag = s.flag && FLAG_LABEL[s.flag]
  return (
    <div role="row" className={`grid grid-cols-2 gap-x-4 gap-y-3 px-5 py-3.5 transition-colors hover:bg-white/[0.02] ${COLS}`}>
      <div role="cell" className="col-span-2 flex min-w-0 items-center gap-3 lg:col-span-1">
        <Photo url={s.image_url} alt="" className="size-11 shrink-0 rounded-md object-cover" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-luna-text" title={s.title}>
            {s.title}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-luna-body">
            <span>{s.category}</span>
            {s.verified_by && <span className="text-luna-muted">Kiểm định {s.verified_by}</span>}
            {flag && <span className={`rounded-sm px-1.5 font-medium ${flag.className}`}>{flag.text}</span>}
            {s.priority && <span className="rounded-sm border border-luna-primary/40 px-1.5 font-medium text-luna-primary">Ưu tiên</span>}
          </p>
        </div>
      </div>

      <div role="cell" className="lg:text-center">
        <p className="text-xs text-luna-body lg:hidden">Giá hiện tại</p>
        <p className="luna-num text-base font-semibold tracking-tight text-luna-primary">{formatDong(s.current_price)}</p>
        {s.bid_increment ? <p className="luna-num text-xs text-luna-muted">Bước +{shortMoney(s.bid_increment)}</p> : null}
      </div>

      <div role="cell" className="lg:text-center">
        <p className="text-xs text-luna-body lg:hidden">Lượt bid</p>
        <p className="luna-num text-sm font-semibold text-luna-text">{s.bid_count}</p>
        {s.bids_per_minute ? <p className="luna-num text-xs text-luna-muted">{decimal1.format(s.bids_per_minute)}/phút</p> : null}
      </div>

      <div role="cell" className="lg:text-center">
        <p className="text-xs text-luna-body lg:hidden">Còn lại</p>
        <p className={`luna-num inline-flex items-center gap-1 text-sm font-semibold ${urgent ? 'text-luna-danger' : ended ? 'text-luna-muted' : 'text-luna-text'}`}>
          {urgent && <Icon name="timer" className="text-base" />}
          {ended ? 'Đang chốt' : countdown(left)}
        </p>
      </div>

      <div role="cell" className="col-span-2 flex items-center justify-end gap-1.5 lg:col-span-1">
        <Link
          to={staffAuctionMonitorPath(s.auction_id)}
          className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border border-luna-primary/40 px-3 text-sm font-semibold text-luna-primary transition-colors hover:bg-luna-primary/10"
        >
          <Icon name="visibility" className="text-base" /> Giám sát
        </Link>
        <Link
          to={`${STAFF_AUCTION_PATHS.sessions}?auction=${encodeURIComponent(s.auction_id)}`}
          aria-label={`Cấu hình phiên ${s.title}`}
          title="Cấu hình phiên"
          className="grid size-9 place-items-center rounded-md text-luna-body transition-colors hover:bg-white/5 hover:text-luna-primary"
        >
          <Icon name="tune" className="text-lg" />
        </Link>
      </div>
    </div>
  )
}

/** Ký gửi cần thẩm định gấp */
export function AppraisalPanel({ items, total, now }: { items: UrgentAppraisal[] | undefined; total: number; now: number }) {
  return (
    <section aria-labelledby="urgent-appraisal" className={`${auctionCard} flex flex-col gap-4 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <h2 id="urgent-appraisal" className="flex items-start gap-3 text-xl font-semibold text-luna-text">
          <Icon name="assignment_late" className="mt-0.5 text-2xl text-luna-primary" />
          Ký gửi cần thẩm định gấp
        </h2>
        {items && (
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-luna-danger-fill text-xs font-bold text-luna-danger">{items.length}</span>
        )}
      </div>

      {!items && <div className="h-48 animate-pulse rounded-md bg-luna-bg/70" />}
      {items?.length === 0 && <p className="text-sm text-luna-muted">Không có hồ sơ nào cần định giá gấp.</p>}
      <ul className="flex flex-col gap-3">
        {items?.map((item) => (
          <li key={item.consignment_id} className="flex gap-3 rounded-md bg-luna-bg/70 p-3">
            <Photo url={item.image_url} alt={item.title} className="size-16 shrink-0 rounded-lg object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate font-bold text-luna-text" title={item.title}>
                  {item.title}
                </p>
                <span className={`shrink-0 text-xs luna-num ${item.vip ? 'font-semibold text-luna-primary' : 'text-luna-muted'}`}>
                  {waited(item.submitted_at, now)}
                </span>
              </div>
              <p className="truncate text-sm text-luna-muted">
                Chủ sở hữu: {item.owner_name}
                {item.owner_tier && ` (${item.owner_tier})`}
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold luna-num text-luna-text">
                  {shortMoney(item.estimate_low)} – {shortMoney(item.estimate_high)}
                </span>
                <Link
                  to={staffAuctionPricingPath(item.consignment_id)}
                  className={`inline-flex h-8 shrink-0 items-center rounded-md border px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-primary ${
                    item.vip
                      ? 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary hover:border-luna-primary'
                      : 'border-white/10 bg-luna-card text-luna-text hover:border-luna-primary/40 hover:text-luna-primary'
                  }`}
                >
                  Duyệt giá
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <Link to={STAFF_AUCTION_PATHS.consignments} className={`${auctionGhostButton} w-full border border-white/10 hover:border-luna-primary/40`}>
        Mở hàng đợi đầy đủ ({total} hiện vật)
      </Link>
    </section>
  )
}

/**
 * Cảnh báo bước giá bất thường do backend phát hiện (lượt bid tăng vượt ngưỡng so với giá liền trước trong phiên đang chạy).
 * Chỉ để theo dõi: v0.8 không cho Staff tạm dừng phiên, rút bid hay khoá bidder (mục 2, "Không làm");
 * khi có sự cố thật thì xử lý bằng thao tác huỷ phiên riêng.
 */
export function AnomalyPanel({
  anomaly,
  others = [],
  rule,
  engine,
}: {
  anomaly: BidAnomaly | null
  /** Các cảnh báo còn lại (không gồm cảnh báo nặng nhất) */
  others?: BidAnomaly[]
  rule?: BidAnomalyRule | null
  engine: AuctionOpsDashboard['guard_engine'] | undefined
}) {
  const threshold = rule ? `+${Math.round(rule.spike_ratio * 100)}%` : null
  return (
    <section
      aria-labelledby="bid-anomaly"
      className="flex flex-col gap-4 rounded-lg border border-luna-danger/25 bg-luna-elevated/40 p-5"
    >
      <h2 id="bid-anomaly" className="flex items-start gap-3 text-xl font-semibold text-luna-text">
        <Icon name="report" className="mt-0.5 text-2xl text-luna-danger" />
        Cảnh báo bước giá bất thường
      </h2>

      {!anomaly ? (
        <p className="text-sm text-luna-muted">
          {rule
            ? `Không có lượt bid nào tăng từ ${threshold} trở lên so với giá liền trước trong ${rule.lookback_hours} giờ qua.`
            : 'Chưa ghi nhận phiên nào có bước giá vượt biên độ cho phép.'}
        </p>
      ) : (
        <div className="flex flex-col gap-3 rounded-md bg-luna-bg/80 p-4">
          <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-luna-danger">
            <span aria-hidden className="size-2 animate-pulse rounded-full bg-luna-danger" />
            Tăng đột biến +{Math.round(anomaly.spike_ratio * 100)}% so với giá liền trước
          </p>
          <p className="text-base font-bold text-luna-text">{anomaly.title}</p>
          <p className="flex items-center justify-between gap-2 text-sm text-luna-body">
            <span>
              Từ: <b className="luna-num text-luna-text">{shortMoney(anomaly.price_from)}</b>
            </span>
            <Icon name="trending_up" className="text-lg text-luna-danger" />
            <span>
              Lên: <b className="luna-num text-luna-danger">{shortMoney(anomaly.price_to)}</b>
            </span>
          </p>
          <p className="rounded-lg bg-white/[0.03] p-3 text-sm leading-6 text-luna-muted">
            Người trả giá: <b className="text-luna-text">{anomaly.bidder_alias}</b> — {anomaly.bidder_note}
          </p>
          <p className="text-xs leading-5 text-luna-muted">
            Theo dõi phiên là chỉ đọc: không tạm dừng, không rút bid. Nếu có sự cố thật, huỷ phiên và cọc được hoàn 100%.
          </p>
          <div className="flex flex-wrap gap-2 [&>*]:flex-1 [&>*]:whitespace-nowrap">
            <Link to={staffAuctionMonitorPath(anomaly.auction_id)} className={`${auctionGhostButton} border border-white/10 hover:border-luna-primary/40`}>
              <Icon name="visibility" className="text-lg" /> Theo dõi phiên
            </Link>
            <Link
              to={`${STAFF_AUCTION_PATHS.cancellations}?auction=${encodeURIComponent(anomaly.auction_id)}`}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-luna-danger/40 bg-luna-danger-fill px-3 text-sm font-semibold text-luna-danger transition hover:border-luna-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-luna-danger"
            >
              <Icon name="cancel" className="text-lg" /> Huỷ phiên
            </Link>
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium uppercase tracking-wider text-luna-muted">{others.length} cảnh báo khác</p>
          <ul className="flex flex-col gap-1.5">
            {others.map((a) => (
              <li key={`${a.auction_id}-${a.price_to}`}>
                <Link
                  to={staffAuctionMonitorPath(a.auction_id)}
                  className="flex items-center justify-between gap-3 rounded-md bg-luna-bg/60 px-3 py-2 text-sm transition hover:bg-luna-bg"
                >
                  <span className="min-w-0 truncate text-luna-text">{a.title}</span>
                  <span className="luna-num shrink-0 font-semibold text-luna-danger">+{Math.round(a.spike_ratio * 100)}%</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rule && (
        <p className="text-xs leading-5 text-luna-muted">
          Gắn cờ khi một lượt bid tăng từ {threshold} trở lên so với giá liền trước (hoặc giá khởi điểm), xét trong {rule.lookback_hours} giờ
          gần nhất; tài khoản tạo dưới {rule.new_account_hours} giờ được ghi chú là tài khoản mới.
        </p>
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
