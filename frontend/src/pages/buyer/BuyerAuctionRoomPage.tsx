import { isAuctionClosed } from '../../utils/auctionOutcome'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { useBuyerShell } from '../../components/buyer/buyerShell'
import { Pill } from '../../components/buyer/BuyerUi'
import { btnPrimary } from '../../components/buyer/buyerStyles'
import { BidPanel } from '../../components/buyer/room/BidPanel'
import type { LotLiveData } from '../../components/buyer/room/BidPanel'
import { DepositDialog } from '../../components/buyer/room/RoomDialogs'
import { URGENT_MINUTES } from '../../components/buyer/room/roomUtils'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { lotCode, money, startText } from '../../components/guest/lunaFormat'
import { LotBidChart } from '../../components/lot/LotBidChart'
import { LotGallery } from '../../components/lot/LotGallery'
import { ShopCard } from '../../components/shop/ShopCard'
import { Icon } from '../../components/common/Icon'
import { useAuctionRoomStream } from '../../hooks/useAuctionRoomStream'
import { useCountdown } from '../../hooks/useCountdown'
import { useAuth } from '../../state/authStore'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { auctionRoomService } from '../../services/auctionRoomService'
import { auctionService } from '../../services/auctionService'
import { productService } from '../../services/productService'
import { pad2 } from '../../utils/format'
import type { AuctionDetail } from '../../types/auction'
import type { AuctionRoomUpdate } from '../../types/auctionRoom'
import type { AuctionBid } from '../../types/bid'
import type { ProductDetail } from '../../types/product'
import { PremiumBadge } from '../../components/guest/AuctionKind'

const EMPTY_LIVE: LotLiveData = { bids: null, next: null, deposit: null }
/** Khung đặt giá lộ ít nhất chừng này (giá + nút) thì ẩn thanh dính đáy trên điện thoại */
const PANEL_VISIBLE_PX = 260

/**
 * Phòng đấu giá của buyer (Trang_đấu_giá_buyer.html): GET phòng (giá, lượt đặt, cọc), SSE cập nhật trực tiếp,
 * đặt cọc (Model_đặt_cọc_buyer.html), đặt giá, Mua ngay. Hộp thoại đặt cọc chỉ mở khi buyer bấm "Đặt cọc"
 * (không tự bật lúc vào phòng: buyer cần xem lô trước khi bị hỏi tiền).
 */
export function BuyerAuctionRoomPage() {
  const { auctionId = '' } = useParams()
  return (
    <BuyerLayout title="Phòng đấu giá">
      <Room key={auctionId} auctionId={auctionId} />
    </BuyerLayout>
  )
}

function Room({ auctionId }: { auctionId: string }) {
  const { user } = useAuth()
  const { refresh: refreshShell } = useBuyerShell()
  const [auction, setAuction] = useState<AuctionDetail | null>(null)
  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [live, setLive] = useState<LotLiveData>(EMPTY_LIVE)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [showDeposit, setShowDeposit] = useState(false)
  const [tab, setTab] = useState<'desc' | 'spec'>('desc')

  // Ghi 1 lượt xem cho "Phiên nổi bật"; lỗi thì bỏ qua
  useEffect(() => { void auctionService.recordView(auctionId).catch(() => undefined) }, [auctionId])

  // Dữ liệu SSE và request có thể về lệch thứ tự: chỉ nhận bản có version mới hơn
  const versionRef = useRef(0)
  const applyPublic = useCallback((u: AuctionRoomUpdate) => {
    if (u.version < versionRef.current) return
    versionRef.current = u.version
    setAuction(u.auction)
    setLive((prev) => ({ ...prev, bids: u.bids, next: u.next_minimum }))
  }, [])

  const refresh = useCallback(
    () =>
      auctionRoomService
        .room(auctionId)
        .then((room) => {
          applyPublic(room)
          setLive((prev) => ({ ...prev, deposit: room.deposit, viewer_order: room.viewer_order }))
          refreshShell()
        })
        .catch(() => undefined), // lỗi khi làm mới → giữ dữ liệu cũ
    [auctionId, applyPublic, refreshShell],
  )

  useEffect(() => {
    let alive = true
    auctionRoomService
      .room(auctionId)
      .then(async (room) => {
        const p = await productService.detail(room.auction.product_id)
        if (!alive) return
        applyPublic(room)
        setLive((prev) => ({ ...prev, deposit: room.deposit, viewer_order: room.viewer_order }))
        setProduct(p)
      })
      .catch((err: unknown) => {
        if (!alive) return
        if (err instanceof ApiError && err.status === 404) setNotFound(true)
        else setError(getErrorMessage(err))
      })
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [auctionId, applyPublic])

  const isActive = auction?.status === 'ACTIVE'
  const onStream = useCallback((u: AuctionRoomUpdate) => applyPublic(u), [applyPublic])
  const resync = useCallback(() => void refresh(), [refresh])
  useAuctionRoomStream(auctionId, isActive, onStream, resync)

  const countdown = useCountdown(isActive ? auction?.end_time : undefined)
  const onDeposited = useCallback(() => { setShowDeposit(false); void refresh() }, [refresh])

  // Thanh dính đáy trên điện thoại chỉ hiện khi khung đặt giá đã ra khỏi màn hình
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [panelInView, setPanelInView] = useState(true)
  const hasPanel = !!auction && !!product
  useEffect(() => {
    const el = panelRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    // Chỉ coi là "đã thấy" khi phần giá + nút của khung lộ đủ cao, không phải khi mới ló mép trên
    const thresholds = Array.from({ length: 21 }, (_, i) => i / 20)
    const io = new IntersectionObserver(([entry]) => {
      const need = Math.min(PANEL_VISIBLE_PX, entry.boundingClientRect.height)
      setPanelInView(entry.intersectionRect.height >= need)
    }, { threshold: thresholds })
    io.observe(el)
    return () => io.disconnect()
  }, [hasPanel])

  if (loading) return <RoomSkeleton />
  if (notFound || error || !auction || !product) {
    return (
      <EmptyBlock icon={notFound ? 'search_off' : 'cloud_off'} title={notFound ? 'Không tìm thấy phiên đấu giá' : 'Chưa tải được phòng đấu giá'} text={notFound ? 'Phiên này không tồn tại hoặc không còn khả dụng.' : error}>
        <Link to="/buyer/auctions" className={btnPrimary}><Icon name="arrow_back" className="text-base" />Về danh sách đấu giá</Link>
      </EmptyBlock>
    )
  }

  const isSeller = user != null && String(user.user_id) === String(auction.seller_id)
  const open = isActive && !!countdown && !countdown.done
  const closed = isAuctionClosed(auction.status) || (isActive && !!countdown?.done)
  const minutesLeft = open && countdown ? countdown.h * 60 + countdown.m : null
  const urgent = minutesLeft != null && minutesLeft < URGENT_MINUTES
  const code = lotCode({ lot_number: auction.lot_number, auction_id: auction.auction_id })
  const price = auction.status === 'SCHEDULED' ? auction.starting_price : (live.next?.current_price ?? auction.current_price)

  const specs = [
    { label: 'Danh mục', value: product.categoryName },
    ...(product.brand ? [{ label: 'Thương hiệu', value: product.brand }] : []),
    ...(product.conditionNote ? [{ label: 'Tình trạng', value: product.conditionNote }] : []),
    ...(product.quantityLabel ? [{ label: 'Số lượng', value: product.quantityLabel }] : []),
    ...(product.attributes ?? []),
    { label: 'Giá khởi điểm', value: money(auction.starting_price) },
    { label: 'Bước giá', value: money(auction.bid_increment) },
    ...(auction.buy_now_price ? [{ label: 'Giá Mua ngay', value: money(auction.buy_now_price) }] : []),
  ]
  const paragraphs = product.description.split(/\n{2,}/).filter(Boolean)
  const timeText = open && countdown
    ? `${countdown.h > 0 ? `${pad2(countdown.h)}:` : ''}${pad2(countdown.m)}:${pad2(countdown.s)}`
    : startText(auction.status === 'SCHEDULED' ? auction.start_time : auction.end_time)
  const needsDeposit = !isSeller && !!live.deposit && !live.deposit.is_registered
  // Cùng cách tính với BidPanel: lượt cao nhất là của mình → dẫn đầu; mình từng đặt mà không dẫn đầu → bị vượt
  const leader = live.bids?.data[0]
  const iLead = leader?.status === 'LEADING' && !!leader.is_mine
  const outbid = !iLead && !!live.bids?.data.some((b) => b.is_mine)
  const barLabel = !open ? (auction.status === 'SCHEDULED' ? 'Giá khởi điểm' : 'Giá hiện tại') : outbid ? 'Bị vượt giá' : iLead ? 'Đang dẫn đầu' : 'Giá hiện tại'
  const barLabelTone = open && outbid ? 'text-luna-danger' : open && iLead ? 'text-luna-success' : 'text-luna-body'
  const showMobileBar = !isSeller && !closed && (open || auction.status === 'SCHEDULED')
  const goToBid = () => {
    panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    document.getElementById('bid-amount')?.focus({ preventScroll: true })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Đường dẫn */}
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1.5 text-xs text-luna-body">
        <Link to="/buyer/home" className="hover:text-luna-primary">Trang chủ</Link>
        <span>/</span>
        <Link to="/buyer/auctions" className="hover:text-luna-primary">Đấu giá</Link>
        <span>/</span>
        <Link to={`/buyer/auctions?danh-muc=${encodeURIComponent(product.categoryId)}`} className="hover:text-luna-primary">{product.categoryName}</Link>
        <span>/</span>
        <span className="line-clamp-1 max-w-[16rem] text-luna-text">{product.productName}</span>
        <span className="luna-num ml-auto rounded-full border border-luna-line px-2.5 py-0.5 text-[11px] text-luna-primary">Mã lô: {code}</span>
      </nav>

      {/* Tiêu đề phiên */}
      <header className="relative flex flex-col justify-between gap-5 overflow-hidden rounded-luna border border-luna-line bg-gradient-to-br from-luna-elevated/80 via-luna-card to-luna-surface p-5 sm:p-7 lg:flex-row lg:items-center">
        <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
        <div className="relative min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {isActive && !closed ? <Pill tone="alert" dot>Đang diễn ra</Pill> : auction.status === 'SCHEDULED' ? <Pill tone="warn" icon="event">Sắp diễn ra</Pill> : <Pill tone="mute" icon="gavel">{auction.status === 'CANCELLED' ? 'Đã huỷ' : 'Đã kết thúc'}</Pill>}
            {live.bids && <Pill tone="mute" icon="gavel"><span className="luna-num">{live.bids.total_bids}</span> lượt trả giá</Pill>}
            {auction.seller?.verified && <Pill tone="ok" icon="verified">Người bán đã xác minh</Pill>}
            {auction.service_type === 'PREMIUM' && <PremiumBadge size="md" />}
          </div>
          <h1 className="mt-3 text-2xl font-semibold leading-tight text-luna-text sm:text-3xl">{product.productName}</h1>
          <p className="mt-1 text-sm text-luna-body">{[product.categoryName, product.brand, auction.auction_name].filter(Boolean).join(' • ')}</p>
        </div>
        <div className={`relative shrink-0 rounded-luna-sm border px-5 py-4 ${urgent ? 'border-luna-danger/50 bg-luna-danger-fill/50' : 'border-luna-line bg-luna-surface/70'}`}>
          <p className={`text-[11px] font-semibold uppercase tracking-wider ${urgent ? 'text-luna-danger' : 'text-luna-body'}`}>
            {open ? 'Thời gian còn lại' : auction.status === 'SCHEDULED' ? 'Mở phiên lúc' : 'Kết thúc lúc'}
          </p>
          <p role={open ? 'timer' : undefined} className={`luna-num mt-1 flex items-center gap-2 text-3xl font-bold ${urgent ? 'text-luna-danger' : 'text-luna-text'}`}>
            <Icon name={open ? 'timer' : auction.status === 'SCHEDULED' ? 'event' : 'flag'} className="text-2xl" />
            {timeText}
          </p>
          {open && <p className="mt-1 text-[11px] text-luna-body">Tự gia hạn khi có lượt đặt giá phút cuối{auction.extended_minutes ? ` · đã gia hạn ${auction.extended_minutes} phút` : ''}</p>}
        </div>
      </header>

      {/* Nội dung chính: dưới lg, bảng đặt giá nằm ngay sau ảnh */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="contents lg:col-span-7 lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <LotGallery images={product.images ?? []} title={product.productName} />

          <div className="max-lg:order-3 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6">
            <div role="tablist" aria-label="Thông tin sản phẩm" className="grid grid-cols-2 gap-1 rounded-luna-sm border border-luna-line bg-luna-surface/70 p-1">
              {([['desc', 'Mô tả sản phẩm'], ['spec', 'Thông số & tình trạng']] as const).map(([k, label]) => (
                <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-md px-3 py-2 text-sm font-semibold transition-colors ${tab === k ? 'bg-luna-primary text-luna-on-primary' : 'text-luna-body hover:text-luna-text'}`}>
                  {label}
                </button>
              ))}
            </div>
            {tab === 'desc' ? (
              <div className="mt-5 flex max-w-[75ch] flex-col gap-3 whitespace-pre-line text-[15px] leading-7 text-luna-body">
                {paragraphs.length ? paragraphs.map((p, i) => <p key={i}>{p}</p>) : <p>Người bán chưa cung cấp mô tả.</p>}
              </div>
            ) : (
              <dl className="mt-5 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {specs.map((s) => (
                  <div key={s.label} className="border-t border-luna-line/60 py-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">{s.label}</dt>
                    <dd className="mt-1 text-sm text-luna-text">{s.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div id="seller" className="max-lg:order-4 scroll-mt-24"><ShopCard sellerId={auction.seller_id} buyer /></div>
          <div className="nx-theme max-lg:order-5"><LotBidChart bids={live.bids} startingPrice={auction.starting_price} live={open} /></div>
        </div>

        <div ref={panelRef} className="max-lg:order-2 scroll-mt-20 lg:col-span-5">
          <BidPanel
            auction={auction}
            live={live}
            isSeller={isSeller}
            minutesLeft={minutesLeft}
            open={open}
            closed={closed}
            onDeposit={() => setShowDeposit(true)}
            onChanged={refresh}
          />
        </div>
      </div>

      {/* Lịch sử đặt giá + quy chế */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <BidHistoryTable bids={live.bids?.data ?? []} total={live.bids?.total_bids ?? 0} startPrice={auction.starting_price} startTime={auction.start_time} />
        <section className="rounded-luna border border-luna-line bg-luna-card/70 p-5 sm:p-6 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="gavel" className="text-xl text-luna-primary" />Quy chế phiên đấu giá</h2>
          <ol className="mt-4 flex flex-col gap-4 text-sm leading-relaxed text-luna-body">
            {[
              ['Phương thức đặt giá', 'Đặt giá thủ công theo bước giá, hoặc bật đặt giá tự động với một mức trần: mỗi khi bị vượt giá, hệ thống tự trả thêm một bước giá cho bạn, không vượt quá trần. Trần chỉ nâng được, không hạ; hai trần bằng nhau thì người đặt trước dẫn đầu. Lượt đặt tự động có giá trị ràng buộc như đặt tay; tắt tự động không rút lại các lượt đã đặt.'],
              ['Khách quan', 'Người bán không được đặt giá trong phiên của chính mình.'],
              ['Thanh toán 24 giờ', 'Người thắng thanh toán phần còn lại trong 24 giờ kể từ khi phiên kết thúc (người bán còn thiếu số đo đóng gói thì tính từ lúc đủ thông tin). Quá hạn sẽ mất tiền cọc và bị trừ điểm uy tín.'],
              ['Hoàn cọc', 'Người không thắng, hoặc phiên bị huỷ / không đạt giá sàn, được hoàn lại toàn bộ tiền cọc vào ví khi phiên kết thúc.'],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="luna-num grid size-6 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-xs font-bold text-luna-primary">{i + 1}</span>
                <p><strong className="text-luna-text">{t}:</strong> {d}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {showMobileBar && (
        <div
          data-room-bar=""
          aria-hidden={panelInView}
          inert={panelInView}
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-luna-line bg-luna-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_32px_rgb(1_10_17/0.4)] backdrop-blur transition-[translate,opacity] duration-200 ease-luna-out lg:hidden ${panelInView ? 'pointer-events-none translate-y-full opacity-0' : ''}`}
        >
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className={`flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider ${barLabelTone}`}>
                {open && (outbid || iLead) && <Icon name={outbid ? 'error' : 'verified'} className="text-sm" />}
                {barLabel}
              </p>
              <p className={`luna-num truncate text-xl font-bold ${open && outbid ? 'text-luna-danger' : 'text-luna-primary'}`}>{money(price)}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${urgent ? 'text-luna-danger' : 'text-luna-body'}`}>{open ? 'Còn lại' : 'Mở phiên'}</p>
              <p className={`luna-num text-base font-bold ${urgent ? 'text-luna-danger' : 'text-luna-text'}`}>{timeText}</p>
            </div>
            {needsDeposit ? (
              <button type="button" onClick={() => setShowDeposit(true)} className={`${btnPrimary} shrink-0 !px-4 !py-3`}>
                <Icon name="account_balance_wallet" className="text-base" />Đặt cọc
              </button>
            ) : open ? (
              <button type="button" onClick={goToBid} className={`${btnPrimary} shrink-0 !px-4 !py-3`}>
                <Icon name="gavel" className="text-base" />{outbid ? 'Đặt lại' : 'Đặt giá'}
              </button>
            ) : null}
          </div>
        </div>
      )}

      {showDeposit && (
        <DepositDialog
          lot={{
            auction_id: auction.auction_id,
            product_name: product.productName,
            image_url: product.images?.[0]?.url ?? product.imageUrl,
            category_name: product.categoryName,
            lot_code: code,
            starting_price: auction.starting_price,
            current_price: price,
            status: auction.status,
            end_time: auction.end_time,
          }}
          onClose={() => setShowDeposit(false)}
          onDeposited={onDeposited}
        />
      )}
    </div>
  )
}

const BID_STATUS: Record<AuctionBid['status'], { label: string; cls: string }> = {
  LEADING: { label: 'Dẫn đầu', cls: 'border-luna-success/40 bg-luna-success/10 text-luna-success' },
  OUTBID: { label: 'Bị vượt', cls: 'border-luna-line bg-luna-elevated text-luna-body' },
  CANCELLED: { label: 'Đã huỷ', cls: 'border-luna-line bg-luna-elevated text-luna-body line-through' },
}

/** Bảng lượt đặt giá công khai (bí danh người đặt), dòng cuối là giá khởi điểm */
function BidHistoryTable({ bids, total, startPrice, startTime }: { bids: AuctionBid[]; total: number; startPrice: number; startTime: string }) {
  const time = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return (
    <section className="overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/50 lg:col-span-7">
      <div className="flex flex-wrap items-end justify-between gap-3 p-5 sm:px-6">
        <div>
          <h2 className="text-lg font-semibold text-luna-text">Lịch sử đặt giá công khai</h2>
          <p className="mt-0.5 text-xs text-luna-body">Người đặt giá được hiển thị bằng bí danh.</p>
        </div>
        <Pill tone="cyan"><span className="luna-num">{total}</span> lượt đặt giá</Pill>
      </div>
      <div className="max-h-[420px] overflow-auto">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="sticky top-0 border-y border-luna-line bg-luna-elevated text-[11px] uppercase tracking-wider text-luna-body">
            <tr>
              <th className="px-5 py-2.5 font-medium">Thời gian</th>
              <th className="px-5 py-2.5 font-medium">Người đặt</th>
              <th className="px-5 py-2.5 text-right font-medium">Mức giá</th>
              <th className="px-5 py-2.5 text-right font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-luna-line/60">
            {bids.map((b) => {
              const st = BID_STATUS[b.status]
              return (
                <tr key={b.bid_id} className={b.is_mine ? 'bg-luna-primary/5' : ''}>
                  <td className="luna-num px-5 py-2.5 text-luna-body">{time(b.bid_time)}</td>
                  <td className="px-5 py-2.5 text-luna-text">
                    <span className="flex items-center gap-2">
                      {b.bidder_alias}
                      {b.is_mine && <span className="rounded-full bg-luna-primary px-1.5 text-[10px] font-bold text-luna-on-primary">Bạn</span>}
                      {b.is_auto_bid && <span className="text-[10px] text-luna-body">Tự động</span>}
                    </span>
                  </td>
                  <td className={`luna-num px-5 py-2.5 text-right font-semibold ${b.status === 'LEADING' ? 'text-luna-primary' : 'text-luna-text'}`}>{money(b.bid_amount)}</td>
                  <td className="px-5 py-2.5 text-right"><span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span></td>
                </tr>
              )
            })}
            <tr className="bg-luna-surface/40">
              <td className="luna-num px-5 py-2.5 text-luna-body">{time(startTime)}</td>
              <td className="px-5 py-2.5 text-luna-body">HỆ THỐNG</td>
              <td className="luna-num px-5 py-2.5 text-right text-luna-body">{money(startPrice)}</td>
              <td className="px-5 py-2.5 text-right"><span className="inline-flex rounded-full border border-luna-line px-2 py-0.5 text-[11px] text-luna-body">Giá khởi điểm</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      {total > bids.length && <p className="luna-num border-t border-luna-line/60 px-5 py-2.5 text-xs text-luna-body">Hiển thị {bids.length} / {total} lượt gần nhất.</p>}
    </section>
  )
}

function RoomSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải phòng đấu giá">
      <div className="h-32 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="h-[420px] rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse lg:col-span-7" />
        <div className="h-[420px] rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse lg:col-span-5" />
      </div>
    </div>
  )
}
