import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { auctionHref, depositFor, hmsLeft, money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { LotBidChart } from '../../components/lot/LotBidChart'
import { AUCTION_STATUS, FORMAT_LABEL, canCancel } from '../../components/seller/auction/auctionLabels'
import { NoteDialog } from '../../components/seller/consignment/ConsignmentParts'
import { PAY_HOURS } from '../../components/seller/dashboard/dashboardData'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { auctionService } from '../../services/auctionService'
import { sellerAuctionService } from '../../services/sellerAuctionService'
import { pad2 } from '../../utils/format'
import type { AuctionBidsResponse } from '../../types/bid'
import type { SellerAuction } from '../../types/sellerAuction'

/** Chi tiết phiên đấu giá dưới góc nhìn người bán (Chi_tiết_đấu_giá_seller.html) */
export function SellerAuctionDetailPage() {
  const { auctionId = '' } = useParams()
  return (
    <SellerLayout title="Chi tiết phiên đấu giá">
      <Detail key={auctionId} auctionId={auctionId} />
    </SellerLayout>
  )
}

function Detail({ auctionId }: { auctionId: string }) {
  const [auction, setAuction] = useState<SellerAuction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    Promise.all([sellerAuctionService.getAuctionDetail(auctionId), auctionService.detail(auctionId).catch(() => null)])
      .then(([detail, pub]) => {
        if (!alive) return
        setAuction(detail && pub ? { ...detail, starting_price: pub.starting_price ?? detail.starting_price } : detail ?? null)
      })
      .catch((cause) => alive && setError(getErrorMessage(cause)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [auctionId])

  if (loading) return <div className="h-[32rem] rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (error || !auction) {
    return (
      <EmptyBlock icon={error ? 'cloud_off' : 'search_off'} title={error ? 'Không tải được phiên' : 'Không tìm thấy phiên'} text={error ?? `Phiên ${auctionId} không tồn tại hoặc bạn không có quyền xem.`}>
        <Link to="/seller/auctions" className={btnPrimary}>Về phiên đấu giá của tôi</Link>
      </EmptyBlock>
    )
  }
  return <Content auction={auction} onChange={setAuction} />
}

function Fact({ label, children, note, accent }: { label: ReactNode; children: ReactNode; note?: string; accent?: boolean }) {
  return (
    <div className={`rounded-luna-sm border p-4 ${accent ? 'border-luna-primary/40 bg-luna-primary/5' : 'border-luna-line bg-luna-surface/50'}`}>
      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-luna-body">{label}</p>
      <p className={`luna-num mt-1 text-lg font-bold ${accent ? 'text-luna-primary' : 'text-luna-text'}`}>{children}</p>
      {note && <p className="mt-0.5 text-[11px] text-luna-body">{note}</p>}
    </div>
  )
}

function Content({ auction: a, onChange }: { auction: SellerAuction; onChange: (a: SellerAuction) => void }) {
  const now = useNow(1000)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const st = AUCTION_STATUS[a.status]
  const live = a.status === 'ACTIVE'
  const ended = a.status === 'ENDED'
  const bids = useMemo(() => a.bid_history ?? [], [a.bid_history])
  const leader = bids[0]
  const start = a.starting_price ?? a.estimate_low
  const price = live ? a.current_bid : ended ? a.hammer_price : null
  const delta = price != null && start ? price - start : null
  const reserve = a.reserve_price ?? null
  const reserveMet = reserve != null && price != null && price >= reserve
  const left = live ? hmsLeft(a.end_time, now) : null
  const payDue = Date.parse(a.end_time) + PAY_HOURS * 3_600_000
  const images = a.image_urls?.length ? a.image_urls : [a.image_url]

  // Đổi lịch sử đặt giá sang dạng biểu đồ dùng chung với phòng đấu giá
  const chartBids = useMemo<AuctionBidsResponse | null>(
    () => bids.length ? {
      auction_id: a.auction_id,
      total_bids: a.bid_count,
      data: bids.map((b, i) => ({ bid_id: `${b.sequence}`, bidder_alias: b.bidder_label, bid_amount: b.amount, bid_time: b.timestamp, status: i === 0 ? 'LEADING' : 'OUTBID', is_mine: false, is_auto_bid: false })),
      pagination: { page: 1, size: bids.length, total_items: bids.length, total_pages: 1 },
    } : null,
    [a.auction_id, a.bid_count, bids],
  )

  async function cancel(reason: string) {
    setBusy(true)
    setCancelError(null)
    try {
      onChange(await sellerAuctionService.cancelAuction(a.auction_id, reason))
      setCancelOpen(false)
      setNotice('Đã huỷ phiên đấu giá.')
    } catch (e) {
      setCancelError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  // Kịch bản sau phiên: chỉ đánh dấu kịch bản đang áp dụng
  const scenario = !ended ? null : a.hammer_price == null ? 'unsold' : a.settlement_status === 'COMPLETED' ? 'paid' : payDue > now ? 'waiting' : 'overdue'

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">
        <Link to="/seller/dashboard" className="hover:underline">Kênh người bán</Link>
        <Icon name="chevron_right" className="text-sm text-luna-muted" />
        <Link to="/seller/auctions" className="hover:underline">Phiên đấu giá của tôi</Link>
        <Icon name="chevron_right" className="text-sm text-luna-muted" />
        <span>#{a.auction_id}</span>
      </nav>

      <section className="flex flex-col gap-3 rounded-luna border border-luna-primary/30 bg-luna-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-3 text-sm text-luna-body">
          <Icon name="shield_person" className="shrink-0 text-2xl text-luna-primary" />
          <span><strong className="text-luna-text">Chế độ theo dõi của người bán.</strong> Phiên do bộ phận đấu giá Luna Cyana vận hành; bạn xem giá, lượt đặt và giá sàn bảo mật của mình.</span>
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          {(live || a.status === 'SCHEDULED' || ended) && <Link to={auctionHref(a.auction_id)} className={btnGhost}><Icon name="open_in_new" className="text-base" />Xem trang của khách</Link>}
          {canCancel(a, now) && <button type="button" onClick={() => { setCancelError(null); setCancelOpen(true) }} className="inline-flex items-center gap-2 rounded-luna-sm border border-luna-danger/40 px-4 py-2.5 text-sm font-semibold text-luna-danger hover:bg-luna-danger/10"><Icon name="cancel" className="text-base" />Huỷ phiên</button>}
        </div>
      </section>

      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={() => setNotice(null)} className={btnGhost}>Đóng</button>}>{notice}</Banner>}
      {a.status === 'REJECTED' && a.reject_reason && <Banner tone="alert" icon="cancel" title="Phiên bị từ chối">{a.reject_reason}</Banner>}
      {a.status === 'PENDING_REVIEW' && <Banner tone="warn" icon="hourglass_top">Phiên đang chờ duyệt; người mua chỉ thấy sau khi được duyệt.</Banner>}

      {/* Hero */}
      <section className="grid gap-6 rounded-luna border border-luna-line bg-gradient-to-br from-luna-elevated/80 via-luna-card to-luna-surface p-5 sm:p-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="relative aspect-square overflow-hidden rounded-luna-sm bg-luna-elevated">
            <FallbackImg src={images[0]} categoryName={a.category} alt={a.product_name} />
            {live && <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-luna-danger px-2 py-0.5 text-[10px] font-bold text-luna-on-primary"><span className="size-1.5 rounded-full bg-luna-surface motion-safe:animate-pulse" />LIVE</span>}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="luna-num rounded-full bg-luna-elevated px-2.5 py-1 text-[11px] font-semibold text-luna-text">Phiên #{a.auction_id}</span>
            <Pill tone="mute" icon="cloud">{FORMAT_LABEL[a.format]}</Pill>
            <Pill tone={st.tone} icon={st.icon}>{st.label}</Pill>
            {reserve != null && (live || ended) && <Pill tone={reserveMet ? 'ok' : 'warn'} icon={reserveMet ? 'check_circle' : 'lock'}>{reserveMet ? 'Đã đạt giá sàn' : 'Chưa đạt giá sàn'}</Pill>}
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-luna-text sm:text-3xl">{a.product_name}</h1>
            <p className="mt-1 text-sm text-luna-body">{[a.category, a.brand, a.location].filter(Boolean).join(' · ')}</p>
            {a.description && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-luna-body">{a.description}</p>}
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p className="flex items-center gap-2 text-luna-body"><Icon name="play_circle" className="text-lg text-luna-primary" />Bắt đầu <span className="text-luna-text">{relativeDay(a.start_time, true)}</span></p>
            <p className="flex items-center gap-2 text-luna-body"><Icon name="flag" className="text-lg text-luna-primary" />Kết thúc {live ? 'dự kiến' : ''} <span className="text-luna-text">{relativeDay(a.end_time, true)}</span></p>
          </div>

          <div className="grid gap-4 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">{live ? 'Giá dẫn đầu hiện tại' : ended ? 'Giá gõ búa' : 'Giá khởi điểm'}</p>
              <p className="luna-num text-3xl font-bold text-luna-primary sm:text-4xl">{money(price ?? start ?? null)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-luna-body">
                {delta != null && delta > 0 && <span className="luna-num flex items-center gap-1 text-luna-success"><Icon name="trending_up" className="text-sm" />+{money(delta)} ({((delta / start) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%)</span>}
                <span><span className="luna-num text-luna-text">{a.bid_count}</span> lượt · <span className="luna-num text-luna-text">{a.bidder_count}</span> người</span>
                {leader && (live || ended) && <span>{live ? 'Dẫn đầu' : 'Người thắng'}: <span className="text-luna-text">{leader.bidder_label}</span></span>}
              </p>
            </div>
            {live && left && (
              <div className="rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 px-4 py-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-primary-soft">Đếm ngược kết thúc</p>
                <p className="luna-num text-2xl font-bold text-luna-text">{left.done ? 'Đang chốt' : `${pad2(left.h)}:${pad2(left.m)}:${pad2(left.s)}`}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Fact label="Giá khởi điểm">{money(start ?? null)}</Fact>
            <Fact label="Bước giá">{money(a.bid_increment ?? null)}</Fact>
            <Fact label="Giá mua ngay">{a.buy_now_price ? money(a.buy_now_price) : 'Không áp dụng'}</Fact>
            <Fact label={<><Icon name="lock" className="text-sm" />Giá sàn bảo mật</>} note="Chỉ bạn và bộ phận đấu giá thấy" accent>{reserve != null ? money(reserve) : 'Chưa đặt'}</Fact>
          </div>
        </div>
      </section>

      {reserve != null && (live || ended) && price != null && (
        reserveMet ? (
          <Banner tone="ok" icon="verified" title="Đã đạt giá sàn bảo mật">
            Giá {live ? 'hiện tại' : 'gõ búa'} <span className="luna-num font-semibold">{money(price)}</span> đã vượt giá sàn <span className="luna-num font-semibold">{money(reserve)}</span>{live ? '; phiên sẽ có người thắng khi hết giờ.' : '.'}
          </Banner>
        ) : (
          <Banner tone="warn" icon="lock" title="Chưa đạt giá sàn bảo mật">
            Còn thiếu <span className="luna-num font-semibold">{money(reserve - price)}</span> so với giá sàn. Nếu kết thúc dưới mức này, phiên không phát sinh giao dịch.
          </Banner>
        )
      )}

      {chartBids && start != null ? (
        <section aria-label="Diễn biến giá" className="min-w-0">
          <LotBidChart bids={chartBids} startingPrice={start} live={live} />
          {a.bid_count > bids.length && <p className="mt-2 text-right text-[11px] text-luna-body">Biểu đồ dựng từ {bids.length} / {a.bid_count} lượt đặt giá gần nhất</p>}
        </section>
      ) : (
        <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-6 text-center text-sm text-luna-body">
          <Icon name="timeline" className="mb-2 text-3xl text-luna-primary" />
          <p>Phiên chưa có lượt đặt giá nào.</p>
        </section>
      )}

      {/* Kịch bản sau phiên */}
      {a.status !== 'CANCELLED' && (
        <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="alt_route" className="text-xl text-luna-primary" />Sau khi phiên kết thúc</h2>
          <p className="mb-4 text-sm text-luna-body">{ended ? 'Kết quả đang áp dụng cho phiên này được đánh dấu.' : 'Các trường hợp có thể xảy ra khi phiên kết thúc.'}</p>
          <div className="grid gap-3 md:grid-cols-3">
            <Scenario on={scenario === 'paid' || scenario === 'waiting'} icon="local_shipping" title="Đã bán" tone="cyan">
              {scenario === 'waiting'
                ? <>Người thắng có {PAY_HOURS} giờ để thanh toán, còn <span className="luna-num font-semibold text-luna-text">{(() => { const l = hmsLeft(new Date(payDue).toISOString(), now); return `${pad2(l.h)}:${pad2(l.m)}:${pad2(l.s)}` })()}</span>.</>
                : scenario === 'paid'
                  ? <>Người mua đã thanh toán <span className="luna-num font-semibold text-luna-text">{money(a.hammer_price)}</span>. <Link to={`/seller/orders/${encodeURIComponent(a.auction_id)}`} className="text-luna-primary hover:underline">Xem đơn bán</Link> để chuẩn bị bàn giao.</>
                  : 'Người thắng thanh toán trong 24 giờ. Sau đó hiện vật được giao tới người mua.'}
            </Scenario>
            <Scenario on={scenario === 'overdue'} icon="timer_off" title="Người thắng quá hạn thanh toán" tone="alert">
              Quá {PAY_HOURS} giờ không thanh toán: cọc của người thắng bị tịch thu, bạn nhận 70% (≈ <span className="luna-num font-semibold text-luna-text">{money(Math.round(depositFor(start ?? a.hammer_price ?? 0) * 0.7))}</span>), sàn nhận 30%; người thắng bị trừ 20 điểm uy tín.
            </Scenario>
            <Scenario on={scenario === 'unsold'} icon="cancel" title="Không đạt giá sàn" tone="warn">
              Không phát sinh giao dịch; bạn giữ quyền sở hữu hiện vật và có thể yêu cầu đấu giá lại trong hồ sơ ký gửi, không thu thêm phí ký gửi.
              {scenario === 'unsold' && <Link to="/seller/consignments?loc=action" className={`${btnPrimary} mt-3 w-full justify-center`}><Icon name="restart_alt" className="text-base" />Đấu giá lại</Link>}
            </Scenario>
          </div>
        </section>
      )}

      {cancelOpen && (
        <NoteDialog
          busy={busy}
          error={cancelError}
          onCancel={() => setCancelOpen(false)}
          onConfirm={(reason) => void cancel(reason)}
          title="Huỷ phiên đấu giá"
          description="Chỉ huỷ được khi phiên chưa bắt đầu hoặc chưa có lượt đặt giá hợp lệ. Thao tác này được ghi lại để đối soát."
          label="Lý do huỷ"
          placeholder="Ví dụ: Hiện vật cần thẩm định lại tình trạng trước khi mở phiên…"
          submitLabel="Huỷ phiên"
          danger
        />
      )}
    </div>
  )
}

function Scenario({ on, icon, title, tone, children }: { on: boolean; icon: string; title: string; tone: 'cyan' | 'alert' | 'warn'; children: ReactNode }) {
  const color = tone === 'alert' ? 'text-luna-danger' : tone === 'warn' ? 'text-luna-primary-soft' : 'text-luna-primary'
  return (
    <div className={`flex flex-col rounded-luna-sm border p-4 transition-opacity ${on ? 'border-luna-primary/60 bg-luna-primary/5' : 'border-luna-line bg-luna-surface/40'}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={`flex items-center gap-2 text-sm font-semibold ${color}`}><Icon name={icon} className="text-lg" />{title}</span>
        {on && <Pill tone="cyan">Áp dụng cho phiên này</Pill>}
      </div>
      <div className="text-sm leading-relaxed text-luna-body">{children}</div>
    </div>
  )
}
