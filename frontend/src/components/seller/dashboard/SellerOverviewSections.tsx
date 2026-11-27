// Các khối của trang Tổng quan người bán: tình trạng phiên, phiên đang chạy, lịch mở, hiệu suất.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { FallbackImg } from '../../guest/LunaCards'
import { hmsLeft, money, startText } from '../../guest/lunaFormat'
import { pad2 } from '../../../utils/format'
import type { SellerAuction, SellerAuctionSummary } from '../../../types/sellerAuction'
import { awaitingPayment, sellerAuctionHref } from './dashboardData'

const auctionsTab = (tab?: string) => (tab ? `/seller/auctions?tab=${tab}` : '/seller/auctions')
const vnDay = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short', day: '2-digit', month: '2-digit' })
const vnTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false })

/**
 * Tình trạng toàn bộ phiên: tổng số làm điểm neo, một thanh tỉ lệ cho thấy phiên đang nằm ở bước nào,
 * chú giải bên dưới là đường tắt sang đúng tab của trang Phiên đấu giá.
 */
export function AuctionStatusOverview({ summary }: { summary: SellerAuctionSummary | null }) {
  if (!summary) {
    return (
      <section aria-label="Tình trạng phiên" className="rounded-luna border border-luna-line px-5 py-4 text-sm text-luna-body">
        Chưa tải được số liệu phiên đấu giá. <Link to={auctionsTab()} className="text-luna-primary hover:underline">Mở trang Phiên đấu giá</Link>
      </section>
    )
  }
  const other = (summary.pending_review ?? 0) + summary.draft + (summary.cancelled ?? 0) + (summary.rejected ?? 0)
  const parts = [
    { key: 'LIVE', label: 'Đang diễn ra', value: summary.live, bar: 'bg-luna-primary', dot: 'bg-luna-primary' },
    { key: 'UPCOMING', label: 'Sắp mở', value: summary.upcoming, bar: 'bg-luna-primary/45', dot: 'bg-luna-primary/45' },
    { key: 'ENDED', label: 'Đã kết thúc', value: summary.ended, bar: 'bg-luna-body/45', dot: 'bg-luna-body/45' },
    { key: undefined, label: 'Chờ duyệt, nháp, huỷ', value: other, bar: 'bg-white/10', dot: 'bg-white/20' },
  ].filter((p) => p.value > 0 || p.key)
  const total = Math.max(1, summary.total)

  return (
    <section aria-label="Tình trạng phiên" className="grid gap-6 border-y border-luna-line py-6 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] md:items-center md:gap-10">
      <div>
        <h2 className="text-sm text-luna-body">Phiên đấu giá của bạn</h2>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="luna-num text-5xl font-bold leading-none tracking-tight text-luna-text">{summary.total}</span>
          <span className="text-sm text-luna-body">phiên</span>
        </p>
        <p className="mt-2 text-sm text-luna-body">
          <span className="luna-num font-semibold text-luna-primary">+{summary.new_this_month}</span> phiên mới tháng này
        </p>
      </div>
      <div className="min-w-0">
        <div className="flex h-2.5 overflow-hidden rounded-full bg-white/5" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
          {parts.map((p) => (p.value > 0 ? <span key={p.label} className={`${p.bar} h-full`} style={{ width: `${(p.value / total) * 100}%` }} /> : null))}
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {parts.map((p) => (
            <li key={p.label}>
              <Link to={auctionsTab(p.key)} className="group block">
                <span className="flex items-center gap-2 text-xs text-luna-body group-hover:text-luna-text">
                  <span aria-hidden className={`size-2 rounded-full ${p.dot}`} />
                  {p.label}
                </span>
                <span className={`luna-num mt-0.5 block text-2xl font-semibold tracking-tight ${p.key === 'LIVE' && p.value ? 'text-luna-primary' : 'text-luna-text'}`}>{p.value}</span>
                <span className="block text-xs text-luna-muted">
                  {p.key === 'LIVE' && (summary.highest_live_bid ? <>Cao nhất <span className="luna-num">{money(summary.highest_live_bid)}</span></> : 'Chưa có lượt đặt giá')}
                  {p.key === 'UPCOMING' && (summary.next_open_time ? `Gần nhất ${startText(summary.next_open_time)}` : 'Chưa có lịch')}
                  {p.key === 'ENDED' && 'Xem kết quả gõ búa'}
                  {!p.key && 'Do bộ phận đấu giá xử lý'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Countdown({ end, now }: { end: string; now: number }) {
  const left = hmsLeft(end, now)
  const closing = !left.done && left.h === 0 && left.m < 10
  return (
    <span className={`luna-num inline-flex items-center gap-1 text-sm font-semibold ${closing ? 'text-luna-danger' : 'text-luna-text'}`}>
      {left.done ? 'Đang chốt kết quả' : `${pad2(left.h)}:${pad2(left.m)}:${pad2(left.s)}`}
    </span>
  )
}

/** Phiên đang chạy: phiên sắp gõ búa nhất được làm nổi bật, các phiên khác xếp gọn bên dưới */
export function LiveAuctions({ live, total, now }: { live: SellerAuction[]; total: number; now: number }) {
  const sorted = [...live].sort((a, b) => Date.parse(a.end_time) - Date.parse(b.end_time))
  const [lead, ...rest] = sorted
  return (
    <section aria-labelledby="live-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="live-title" className="text-xl font-semibold text-luna-text">Đang diễn ra</h2>
          <p className="text-sm text-luna-body">
            {total ? <>Xếp theo giờ gõ búa gần nhất · <span className="luna-num">{total}</span> phiên</> : 'Chưa có phiên nào đang mở'}
          </p>
        </div>
        {total > 0 && (
          <Link to={auctionsTab('LIVE')} className="flex shrink-0 items-center gap-1 text-sm text-luna-primary hover:underline">
            Tất cả <Icon name="arrow_forward" className="text-base" />
          </Link>
        )}
      </div>

      {!lead ? (
        <p className="rounded-luna-sm border border-dashed border-luna-line px-5 py-8 text-center text-sm text-luna-body">
          Khi bộ phận đấu giá mở phiên từ hồ sơ ký gửi của bạn, giá và lượt đặt sẽ hiện ở đây theo thời gian thực.
        </p>
      ) : (
        <div className="overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/40">
          <LeadAuction a={lead} now={now} />
          {rest.length > 0 && (
            <ul className="divide-y divide-luna-line border-t border-luna-line">
              {rest.slice(0, 4).map((a) => (
                <li key={a.auction_id}>
                  <Link to={sellerAuctionHref(a.auction_id)} className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.02] sm:grid-cols-[2.75rem_minmax(0,1fr)_auto_auto] sm:gap-5">
                    <span className="size-11 overflow-hidden rounded-luna-sm bg-luna-elevated">
                      <FallbackImg src={a.image_url} categoryName={a.category} alt="" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-luna-text">{a.product_name}</span>
                      <span className="text-xs text-luna-body">
                        <span className="luna-num">{a.bid_count}</span> lượt · <span className="luna-num">{a.bidder_count}</span> người
                      </span>
                    </span>
                    <span className="luna-num text-right text-sm font-semibold text-luna-primary">{money(a.current_bid ?? a.starting_price ?? null)}</span>
                    <span className="hidden w-20 text-right sm:block"><Countdown end={a.end_time} now={now} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

/** Phiên dẫn đầu: giá hiện tại đặt cạnh khoảng ước tính để người bán biết phiên đang đi tới đâu */
function LeadAuction({ a, now }: { a: SellerAuction; now: number }) {
  const price = a.current_bid ?? a.starting_price ?? 0
  const hasEstimate = a.estimate_high > 0
  const pct = hasEstimate ? Math.min(100, (price / a.estimate_high) * 100) : 0
  const lowPct = hasEstimate ? Math.min(100, (a.estimate_low / a.estimate_high) * 100) : 0
  return (
    <div className="grid gap-5 p-5 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <div className="relative aspect-square overflow-hidden rounded-luna-sm bg-luna-elevated">
        <FallbackImg src={a.image_url} categoryName={a.category} alt="" />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs text-luna-body">
            <span className="inline-flex items-center gap-1.5 font-semibold text-luna-danger">
              <span aria-hidden className="size-1.5 rounded-full bg-luna-danger motion-safe:animate-pulse" />
              Live
            </span>
            <span className="luna-num">#{a.auction_id}</span>
            <span>{a.category}</span>
          </p>
          <h3 className="mt-1 line-clamp-2 text-lg font-semibold leading-snug text-luna-text">{a.product_name}</h3>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="text-xs text-luna-body">Giá hiện tại</p>
            <p className="luna-num text-3xl font-bold leading-tight tracking-tight text-luna-primary">{money(price)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-luna-body">Còn lại</p>
            <Countdown end={a.end_time} now={now} />
          </div>
        </div>
        {hasEstimate && (
          <div>
            <div className="relative h-1.5 rounded-full bg-white/10">
              <span className="absolute inset-y-0 left-0 rounded-full bg-luna-primary" style={{ width: `${pct}%` }} />
              <span aria-hidden className="absolute -top-1 h-3.5 w-px bg-luna-text/60" style={{ left: `${lowPct}%` }} />
            </div>
            <p className="mt-1.5 flex justify-between text-xs text-luna-body">
              <span>
                Ước tính <span className="luna-num text-luna-text">{money(a.estimate_low)}</span> – <span className="luna-num text-luna-text">{money(a.estimate_high)}</span>
              </span>
              <span>{price >= a.estimate_low ? 'Đã vào khoảng ước tính' : 'Chưa tới mức ước tính thấp'}</span>
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-luna-body">
          <span>
            <span className="luna-num font-semibold text-luna-text">{a.bid_count}</span> lượt đặt · <span className="luna-num font-semibold text-luna-text">{a.bidder_count}</span> người tham gia
          </span>
          <Link to={sellerAuctionHref(a.auction_id)} className="inline-flex items-center gap-1 font-semibold text-luna-primary hover:underline">
            Theo dõi phiên <Icon name="arrow_forward" className="text-base" />
          </Link>
        </div>
      </div>
    </div>
  )
}

/** Lịch mở phiên: ngày ở cột trái để nhìn ra thứ tự trong tuần */
export function UpcomingAuctions({ upcoming, total }: { upcoming: SellerAuction[]; total: number }) {
  return (
    <section aria-labelledby="upcoming-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="upcoming-title" className="text-xl font-semibold text-luna-text">Sắp mở</h2>
          <p className="text-sm text-luna-body">
            <span className="luna-num">{total}</span> phiên đã lên lịch
          </p>
        </div>
        {total > 0 && (
          <Link to={auctionsTab('UPCOMING')} className="flex shrink-0 items-center gap-1 text-sm text-luna-primary hover:underline">
            Tất cả <Icon name="arrow_forward" className="text-base" />
          </Link>
        )}
      </div>
      {upcoming.length === 0 ? (
        <p className="rounded-luna-sm border border-dashed border-luna-line px-5 py-8 text-center text-sm text-luna-body">Chưa có phiên nào được lên lịch.</p>
      ) : (
        <ol className="divide-y divide-luna-line border-y border-luna-line">
          {upcoming.map((a) => {
            const start = new Date(a.start_time)
            return (
              <li key={a.auction_id}>
                <Link to={sellerAuctionHref(a.auction_id)} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 py-3 transition-colors hover:bg-white/[0.02]">
                  <span className="text-xs text-luna-body">
                    <span className="block capitalize">{vnDay.format(start)}</span>
                    <span className="luna-num block text-sm font-semibold text-luna-text">{vnTime.format(start)}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-luna-text">{a.product_name}</span>
                    <span className="text-xs text-luna-body">
                      {a.starting_price ? <>Khởi điểm <span className="luna-num">{money(a.starting_price)}</span></> : a.category}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/** Hiệu suất phiên: tính từ các phiên đã kết thúc gần nhất mà trang đang tải */
export function AuctionPerformance({ ended, now }: { ended: SellerAuction[]; now: number }) {
  const sold = ended.filter((a) => a.hammer_price != null)
  const hammerTotal = sold.reduce((s, a) => s + (a.hammer_price ?? 0), 0)
  const paid = sold.filter((a) => a.settlement_status === 'COMPLETED').length
  const waiting = ended.filter((a) => awaitingPayment(a, now)).length
  const rate = ended.length ? sold.length / ended.length : null
  const avgBids = ended.length ? ended.reduce((s, a) => s + a.bid_count, 0) / ended.length : null
  return (
    <section aria-labelledby="perf-title" className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 id="perf-title" className="text-xl font-semibold text-luna-text">Hiệu suất phiên</h2>
        <p className="text-sm text-luna-body">
          Trên <span className="luna-num">{ended.length}</span> phiên kết thúc gần nhất
        </p>
      </div>
      {ended.length === 0 ? (
        <p className="rounded-luna-sm border border-dashed border-luna-line px-5 py-8 text-center text-sm text-luna-body">Chưa có phiên nào kết thúc.</p>
      ) : (
        <div className="rounded-luna border border-luna-line bg-luna-elevated/40 p-5">
          <p className="text-xs text-luna-body">Tỉ lệ bán được</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="luna-num text-3xl font-bold leading-none tracking-tight text-luna-text">{rate == null ? '—' : `${Math.round(rate * 100)}%`}</span>
            <span className="text-sm text-luna-body">
              <span className="luna-num">{sold.length}</span>/<span className="luna-num">{ended.length}</span> phiên có người thắng
            </span>
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <span className="block h-full rounded-full bg-luna-primary" style={{ width: `${(rate ?? 0) * 100}%` }} />
          </div>
          <dl className="mt-5 flex flex-col divide-y divide-luna-line/60 border-t border-luna-line/60 text-sm">
            <Row label="Tổng giá gõ búa" value={<span className="luna-num font-semibold text-luna-text">{money(hammerTotal)}</span>} />
            <Row label="Người mua đã thanh toán" value={<span className="luna-num font-semibold text-luna-text">{paid}</span>} />
            <Row
              label="Đang chờ thanh toán"
              value={<span className={`luna-num font-semibold ${waiting ? 'text-luna-primary-soft' : 'text-luna-text'}`}>{waiting}</span>}
            />
            <Row label="Lượt đặt trung bình mỗi phiên" value={<span className="luna-num font-semibold text-luna-text">{avgBids == null ? '—' : avgBids.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}</span>} />
          </dl>
        </div>
      )}
    </section>
  )
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 first:pt-3 last:pb-0">
      <dt className="text-luna-body">{label}</dt>
      <dd className="shrink-0 text-right">{value}</dd>
    </div>
  )
}
