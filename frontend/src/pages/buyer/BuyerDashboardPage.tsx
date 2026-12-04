import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { useBuyerShell } from '../../components/buyer/buyerShell'
import { useNow } from '../../hooks/useNow'
import { useWatchToggle } from '../../components/buyer/useWatchToggle'
import { Banner, StatTile } from '../../components/buyer/BuyerUi'
import { relativeDay } from '../../components/buyer/buyerStyles'
import { useAsync } from '../../components/guest/useAsync'
import { AuctionCard, CardSkeletons, FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { liveAuctionService } from '../../services/liveAuctionService'
import { bidService } from '../../services/bidService'
import { addressService } from '../../services/addressService'
import { useBalanceHidden, MASKED_AMOUNT } from '../../hooks/useBalanceHidden'
import type { MyBid } from '../../types/bid'

const ENDED = new Set(['WON', 'LOST', 'CANCELLED'])

const RESULT: Record<string, { label: string; cls: string; icon: string }> = {
  WON: { label: 'Đã thắng', cls: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary', icon: 'emoji_events' },
  LOST: { label: 'Không trúng (hoàn cọc)', cls: 'border-luna-line bg-luna-elevated text-luna-body', icon: 'undo' },
  CANCELLED: { label: 'Phiên đã huỷ', cls: 'border-luna-line bg-luna-elevated text-luna-body', icon: 'block' },
  // Thắng nhưng kết quả bị huỷ (vd. sản phẩm không còn đủ điều kiện bán), cọc đã hoàn: không thanh toán nữa
  VOIDED: { label: 'Đã huỷ kết quả (hoàn cọc)', cls: 'border-luna-line bg-luna-elevated text-luna-body', icon: 'block' },
}

/**
 * Tổng quan tài khoản người mua (Tổng_quan_buyer.html), dữ liệu thật:
 * ví (/wallet), tổng quan đặt giá (/bids/me/summary), lịch sử (/bids/me), hồ sơ (/profile/me), địa chỉ, phiên nổi bật (/auction/trending_lots).
 * Thiết kế có "đăng nhập gần nhất", thông báo, hạn mức đấu giá, VIP… backend chưa có nên không hiển thị.
 */
export function BuyerDashboardPage() {
  return (
    <BuyerLayout title="Tổng quan tài khoản">
      <Dashboard />
    </BuyerLayout>
  )
}

function Dashboard() {
  const { wallet, summary, profile } = useBuyerShell()
  const { hidden } = useBalanceHidden()
  const now = useNow()
  const watch = useWatchToggle()
  const featured = useAsync(() => liveAuctionService.trendingLots(4).then((r) => r.items), 'trending')
  const myBids = useAsync(() => bidService.myBids({ page: 1, size: 50 }).then((r) => r.data), 'my-bids')
  const addresses = useAsync(() => addressService.listAddresses(), 'addresses')

  const show = (v: number | undefined | null) => (hidden ? MASKED_AMOUNT : v == null ? '—' : money(v))
  const closed = (myBids.data ?? []).filter((b) => ENDED.has(b.status)).sort((a, b) => +new Date(b.end_time) - +new Date(a.end_time)).slice(0, 5)
  // Lô thắng chưa thanh toán (lô đã trả xong chỉ còn xem đơn)
  const won = (myBids.data ?? []).filter((b) => b.status === 'WON' && !b.paid && !b.result_voided)
  const awaiting = summary?.won_awaiting_payment ?? 0
  // Lô chờ người bán bổ sung số đo: chưa thanh toán được, đồng hồ thanh toán chưa chạy -> không giục trả trước hạn
  const waitingSeller = Math.min(summary?.won_awaiting_seller ?? 0, awaiting)
  const payable = awaiting - waitingSeller
  // Chỉ thẳng tới 1 phiên khi chắc chắn: đúng 1 phiên thắng chưa trả và cũng đúng 1 phiên chờ trả
  const onlyOne = awaiting === 1 && won.length === 1 ? won[0] : null
  const profileMissing = profile != null && (!profile.phone_number || (addresses.data != null && addresses.data.length === 0))
  const name = profile?.full_name || profile?.user_name

  return (
    <div className="flex flex-col gap-8">
      {/* Tiêu đề trang */}
      <header className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-luna-primary">Tài khoản người mua</span>
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Tổng quan tài khoản</h1>
        {name && <p className="text-sm text-luna-body">Xin chào, <span className="font-medium text-luna-text">{name}</span>. Đây là tình hình ví và các phiên đấu giá của bạn.</p>}
      </header>

      {/* Nhắc việc */}
      {(awaiting > 0 || profileMissing) && (
        <div className="flex flex-col gap-3">
          {payable > 0 && (
            <Banner
              tone="alert"
              icon="timer"
              action={
                <Link
                  to={onlyOne ? `/auction/${encodeURIComponent(onlyOne.auction_id)}/pay` : '/buyer/cart'}
                  className="shrink-0 rounded-full bg-luna-danger px-5 py-2 text-center text-xs font-bold uppercase tracking-wider text-luna-on-primary transition-colors hover:bg-luna-danger/90"
                >
                  Thanh toán ngay
                </Link>
              }
            >
              {onlyOne ? (
                <>Bạn đã thắng phiên <strong>{onlyOne.product_name}</strong>. Hãy thanh toán phần còn lại trước hạn để không mất tiền cọc.</>
              ) : (
                <>Bạn có <strong className="luna-num">{payable}</strong> phiên đã thắng đang chờ thanh toán. Hãy thanh toán trước hạn để không mất tiền cọc.</>
              )}
            </Banner>
          )}
          {waitingSeller > 0 && (
            <Banner tone="warn" icon="hourglass_top">
              {onlyOne ? (
                <>Bạn đã thắng phiên <strong>{onlyOne.product_name}</strong>. </>
              ) : (
                <>Bạn có <strong className="luna-num">{waitingSeller}</strong> phiên đã thắng đang chờ người bán bổ sung thông tin. </>
              )}
              Thời hạn thanh toán chưa bắt đầu tính, tiền cọc vẫn được giữ nguyên. Chúng tôi sẽ gửi email khi bạn có thể thanh toán.
            </Banner>
          )}
          {profileMissing && (
            <Banner
              tone="warn"
              icon="warning"
              action={
                <Link to="/buyer/profile" className="shrink-0 rounded-full border border-luna-primary/60 px-5 py-2 text-center text-xs font-bold uppercase tracking-wider text-luna-primary-soft transition-colors hover:bg-luna-primary/10">
                  Hoàn thiện hồ sơ
                </Link>
              }
            >
              <strong>Hồ sơ chưa đủ thông tin:</strong> bổ sung{!profile?.phone_number && ' số điện thoại'}
              {!profile?.phone_number && addresses.data?.length === 0 && ' và'}
              {addresses.data?.length === 0 && ' địa chỉ nhận hàng'} để đặt cọc và thanh toán nhanh hơn.
            </Banner>
          )}
        </div>
      )}

      {/* 4 ô số liệu */}
      <section aria-label="Số liệu tài khoản" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Số dư khả dụng"
          icon="account_balance_wallet"
          value={<span className="text-luna-primary">{show(wallet?.balance)}</span>}
          sub="Sẵn sàng đặt cọc"
          action={<Link to="/buyer/wallet" className="font-semibold text-luna-primary hover:underline">+ Nạp tiền</Link>}
        />
        <StatTile label="Tiền cọc đang khoá" icon="lock_clock" value={show(wallet?.heldBalance)} sub="Tự hoàn khi phiên kết thúc mà bạn không thắng" />
        <StatTile
          label="Phiên đang tham gia"
          icon="gavel"
          value={summary?.active ?? '—'}
          sub={summary ? <>Đang dẫn đầu <span className="luna-num font-semibold text-luna-primary">{summary.leading}</span> phiên</> : 'Đang tải…'}
          action={<Link to="/buyer/history" className="font-semibold text-luna-primary hover:underline">Chi tiết</Link>}
        />
        <StatTile
          label="Phiên chờ thanh toán"
          icon="pending_actions"
          tone={payable > 0 ? 'alert' : 'cyan'}
          value={summary?.won_awaiting_payment ?? '—'}
          sub={payable > 0 ? 'Cần thanh toán sớm' : waitingSeller > 0 ? 'Chờ người bán bổ sung thông tin' : 'Không có phiên nào cần thanh toán'}
          action={awaiting > 0 ? <Link to="/buyer/cart" className="font-semibold text-luna-danger hover:underline">Xem</Link> : undefined}
        />
      </section>

      {/* Phiên nổi bật */}
      <section aria-labelledby="featured-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="featured-title" className="text-2xl font-semibold text-luna-text">Phiên nổi bật</h2>
            <p className="text-sm text-luna-body">Các phiên đang diễn ra được quan tâm nhiều nhất.</p>
          </div>
          <Link to="/buyer/auctions" className="flex items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">
            Xem tất cả phiên <Icon name="chevron_right" className="text-lg" />
          </Link>
        </div>
        {featured.loading ? (
          <CardSkeletons count={4} grid="grid gap-5 sm:grid-cols-2 2xl:grid-cols-4" />
        ) : featured.error ? (
          <EmptyBlock icon="cloud_off" title="Chưa tải được phiên nổi bật" text={featured.error} />
        ) : !featured.data?.length ? (
          <EmptyBlock icon="gavel" title="Chưa có phiên nào đang diễn ra" text="Các phiên sắp mở sẽ xuất hiện ở trang Đấu giá.">
            <Link to="/buyer/auctions" className="mt-2 inline-flex rounded-full bg-luna-primary px-5 py-2 text-xs font-bold uppercase tracking-wider text-luna-on-primary">Xem trang Đấu giá</Link>
          </EmptyBlock>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-4">
            {featured.data.map((lot) => <AuctionCard key={lot.auction_id} lot={lot} now={now} href={`/auction/${encodeURIComponent(lot.auction_id)}`} watch={watch(lot)} />)}
          </div>
        )}
      </section>

      {/* Phiên đã chốt gần đây */}
      <section aria-labelledby="closed-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="closed-title" className="text-2xl font-semibold text-luna-text">Phiên đã chốt gần đây</h2>
            <p className="text-sm text-luna-body">Kết quả các phiên bạn đã tham gia.</p>
          </div>
          <Link to="/buyer/history" className="flex items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">
            Toàn bộ lịch sử <Icon name="chevron_right" className="text-lg" />
          </Link>
        </div>
        <div className="overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/50">
          {myBids.loading ? (
            <div className="h-48 motion-safe:animate-pulse" aria-busy="true" />
          ) : myBids.error ? (
            <p className="p-6 text-sm text-luna-danger">{myBids.error}</p>
          ) : closed.length === 0 ? (
            <p className="p-8 text-center text-sm text-luna-body">Bạn chưa có phiên nào đã kết thúc.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-luna-line bg-luna-elevated/60 text-[11px] uppercase tracking-wider text-luna-body">
                  <tr>
                    <th className="px-5 py-3 font-medium">Sản phẩm</th>
                    <th className="px-5 py-3 font-medium">Thời gian chốt</th>
                    <th className="px-5 py-3 font-medium">Kết quả</th>
                    <th className="px-5 py-3 text-right font-medium">Giá (VND)</th>
                    <th className="px-5 py-3 text-right font-medium">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-luna-line/60">
                  {closed.map((b) => <ClosedRow key={b.bid_id} bid={b} />)}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

function ClosedRow({ bid }: { bid: MyBid }) {
  const voided = bid.status === 'WON' && !!bid.result_voided
  const r = voided ? RESULT.VOIDED : RESULT[bid.status] ?? RESULT.CANCELLED
  const won = bid.status === 'WON' && !voided
  const price = bid.status === 'WON' && bid.hammer_price != null ? bid.hammer_price : bid.my_bid_amount
  return (
    <tr className="transition-colors hover:bg-luna-elevated/40">
      <td className="px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="size-12 shrink-0 overflow-hidden rounded-luna-sm bg-luna-card">
            <FallbackImg src={bid.image_url} categoryName="" alt="" />
          </div>
          <p className="line-clamp-2 font-medium text-luna-text">{bid.product_name}</p>
        </div>
      </td>
      <td className="px-5 py-3 text-luna-body">{relativeDay(bid.end_time)}</td>
      <td className="px-5 py-3">
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${r.cls}`}>
          <Icon name={r.icon} className="text-sm" />{r.label}
        </span>
      </td>
      <td className="px-5 py-3 text-right">
        <span className={`luna-num font-semibold ${won ? 'text-luna-primary' : 'text-luna-text'}`}>{money(price)}</span>
        {won && <span className="luna-num block text-[11px] text-luna-body">Đã cọc: {money(bid.deposit.required_amount)}</span>}
        {voided && <span className="luna-num block text-[11px] text-luna-body">Cọc đã hoàn: {money(bid.deposit.required_amount)}</span>}
      </td>
      <td className="px-5 py-3 text-right">
        <Link
          to={won && bid.paid ? `/buyer/orders/${encodeURIComponent(bid.auction_id)}` : won ? `/auction/${encodeURIComponent(bid.auction_id)}/pay` : `/auction/${encodeURIComponent(bid.auction_id)}`}
          className={`inline-flex rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
            won && !bid.paid ? 'bg-luna-primary text-luna-on-primary hover:bg-luna-primary-hover' : 'border border-luna-line text-luna-body hover:text-luna-primary'
          }`}
        >
          {won && bid.paid ? 'Xem đơn' : won ? 'Thanh toán' : 'Xem lại'}
        </Link>
      </td>
    </tr>
  )
}
