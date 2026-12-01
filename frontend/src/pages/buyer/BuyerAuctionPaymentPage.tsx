import { auctionAction } from '../../utils/auctionOutcome'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { PageHeader, Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { prepareLotCheckout } from '../../components/buyer/checkout/checkoutFlow'
import { CheckoutForm } from '../../components/buyer/checkout/CheckoutForm'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { useCountdown } from '../../hooks/useCountdown'
import { getErrorMessage } from '../../services/apiError'
import { auctionRoomService } from '../../services/auctionRoomService'
import { productService } from '../../services/productService'
import { pad2 } from '../../utils/format'
import type { AuctionDetail } from '../../types/auction'
import type { CheckoutSession } from '../../types/payment'

const PAY_HOURS = 24

type Lot = { auction: AuctionDetail; name: string; image: string | null; category: string; won: boolean; winningBid: number }

/**
 * Thanh toán phiên đấu giá đã thắng (Thanh_toán_đấu_giá_buyer.html).
 * Nối luồng thật: POST /carts/items → PATCH /carts/selection → POST /payments/checkouts → shipping-quote (GHN) → pay (ví / VNPAY).
 */
export function BuyerAuctionPaymentPage() {
  const { auctionId = '' } = useParams()
  return (
    <BuyerLayout title="Thanh toán phiên đấu giá">
      <Payment key={auctionId} auctionId={auctionId} />
    </BuyerLayout>
  )
}

function Payment({ auctionId }: { auctionId: string }) {
  const navigate = useNavigate()
  const [lot, setLot] = useState<Lot | null>(null)
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [busy, setBusy] = useState(false)
  const [fatal, setFatal] = useState('')
  const [loading, setLoading] = useState(true)

  const start = useCallback(async (productId: string) => {
    const s = await prepareLotCheckout(productId)
    if (s.status === 'pending' || s.status === 'paid') { navigate('/buyer/payment', { replace: true }); return }
    setSession(s)
  }, [navigate])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const room = await auctionRoomService.room(auctionId)
      if (!alive) return
      const action = auctionAction(auctionId, room.auction.status, true, room.viewer_order, !!room.auction.result_voided)
      if (action.kind === 'ORDER') { navigate(action.href!, { replace: true }); return }
      // Kết quả lô đã huỷ, cọc đã hoàn: không mở phiên thanh toán, quay về phòng để xem thông báo
      if (action.kind === 'VOIDED') { navigate(`/auction/${encodeURIComponent(auctionId)}`, { replace: true }); return }
      const product = await productService.detail(room.auction.product_id)
      const leader = room.bids?.data[0]
      const won = room.auction.status === 'ENDED' && !!leader && leader.status === 'LEADING' && leader.is_mine
      const info: Lot = { auction: room.auction, name: product.productName, image: product.images?.[0]?.url ?? product.imageUrl ?? null, category: product.categoryName, won, winningBid: leader?.bid_amount ?? room.auction.current_price }
      if (!alive) return
      setLot(info)
      // Hạn tính từ lúc dữ liệu người bán đủ (payment_due_at); đang chờ người bán thì chưa có hạn
      const dueAt = room.auction.payment_due_at ? Date.parse(room.auction.payment_due_at) : Date.parse(room.auction.end_time) + PAY_HOURS * 3_600_000
      if (won && !room.auction.awaiting_seller_data && dueAt > Date.now()) await start(room.auction.product_id)
    })()
      .catch((e) => alive && setFatal(getErrorMessage(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [auctionId, start, navigate])

  const awaitingSeller = !!lot?.auction.awaiting_seller_data || session?.items[0]?.deadline?.type === 'AWAITING_SELLER'
  const due = lot && !awaitingSeller
    ? new Date(Date.parse(session?.items[0]?.deadline?.expires_at ?? '') || Date.parse(lot.auction.payment_due_at ?? '') || Date.parse(lot.auction.end_time) + PAY_HOURS * 3_600_000).toISOString()
    : undefined
  const dueLeft = useCountdown(due)
  const overdue = !!dueLeft?.done

  const retry = async () => {
    if (!lot) return
    setBusy(true)
    setFatal('')
    try { await start(lot.auction.product_id) } catch (e) { setFatal(getErrorMessage(e)) } finally { setBusy(false) }
  }

  if (loading) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!lot) {
    return (
      <EmptyBlock icon="cloud_off" title="Chưa tải được thông tin thanh toán" text={fatal || 'Vui lòng thử lại sau.'}>
        <Link to="/buyer/cart" className={btnPrimary}>Về giỏ lô đấu giá</Link>
      </EmptyBlock>
    )
  }

  const header = (
    <>
      <PageHeader
        trail={['Tài khoản người mua', 'Giỏ lô đấu giá', 'Thanh toán']}
        title="Thanh toán phiên đấu giá"
        text={`Thanh toán phần còn lại sau khi cấn trừ tiền cọc, trong vòng ${PAY_HOURS} giờ kể từ khi bắt đầu tính giờ thanh toán.`}
      />
      <LotRibbon lot={lot} due={due} dueLeft={dueLeft} awaitingSeller={awaitingSeller} />
    </>
  )

  if (!lot.won) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="gavel" title={lot.auction.status === 'ACTIVE' ? 'Phiên chưa kết thúc' : 'Bạn không phải người thắng phiên này'} text="Chỉ người thắng phiên mới thanh toán được, sau khi phiên kết thúc.">
          <Link to={`/auction/${encodeURIComponent(auctionId)}`} className={btnPrimary}>Về phòng đấu giá</Link>
        </EmptyBlock>
      </div>
    )
  }

  if (overdue && session?.status !== 'pending') {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <section className="overflow-hidden rounded-luna border border-luna-danger/40 bg-luna-danger-fill/30">
          <div className="flex flex-col justify-between gap-4 border-b border-luna-danger/30 p-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <span className="grid size-14 place-items-center rounded-full bg-luna-danger/15 text-luna-danger"><Icon name="cancel" className="text-3xl" /></span>
              <div>
                <Pill tone="alert">Giao dịch không hoàn tất</Pill>
                <h2 className="mt-2 text-xl font-semibold text-luna-text">Quá hạn thanh toán</h2>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-4 p-6 text-sm leading-relaxed text-luna-body">
            <p>Đã quá hạn {PAY_HOURS} giờ thanh toán. Theo quy định, tiền cọc của phiên bị giữ lại và tài khoản bị trừ điểm uy tín.</p>
            <div className="flex flex-wrap gap-2">
              <Link to="/buyer/auctions" className={btnGhost}><Icon name="arrow_back" className="text-base" />Quay lại danh sách đấu giá</Link>
              <Link to="/huong-dan" className={btnGhost}><Icon name="support_agent" className="text-base" />Xem hướng dẫn / hỗ trợ</Link>
            </div>
          </div>
        </section>
      </div>
    )
  }

  // Lô chờ người bán bổ sung số đo: chưa mở phiên thanh toán là trạng thái bình thường, không phải lỗi
  if (!session && awaitingSeller) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="pending" title="Chưa thể thanh toán lô này" text="Người bán đang bổ sung số đo đóng gói để tính phí giao hàng. Thời hạn thanh toán chưa bắt đầu tính; bạn sẽ nhận email khi có thể thanh toán. Tiền cọc vẫn được giữ.">
          <Link to="/buyer/cart" className={btnGhost}>Về giỏ lô đấu giá</Link>
        </EmptyBlock>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="error" title="Chưa tạo được phiên thanh toán" text={fatal || 'Lô này có thể đã được thanh toán hoặc không còn khả dụng.'}>
          <button type="button" onClick={() => void retry()} disabled={busy} className={btnPrimary}>Thử lại</button>
          <Link to="/buyer/cart" className={btnGhost}>Về giỏ lô đấu giá</Link>
        </EmptyBlock>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {header}
      <CheckoutForm key={session.id} session={session} blocked={overdue} onRestart={() => start(lot.auction.product_id)} />
    </div>
  )
}

function LotRibbon({ lot, due, dueLeft, awaitingSeller }: { lot: Lot; due?: string; dueLeft: ReturnType<typeof useCountdown>; awaitingSeller: boolean }) {
  return (
    <section className="relative flex flex-col gap-5 overflow-hidden rounded-luna border border-luna-line bg-gradient-to-br from-luna-elevated/80 via-luna-card to-luna-surface p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-luna-primary/10 blur-3xl" aria-hidden="true" />
      <div className="relative flex min-w-0 items-center gap-4">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated">
          <FallbackImg src={lot.image} categoryName={lot.category} alt="" />
          {lot.won && <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-luna-success/90 py-0.5 text-[10px] font-bold text-luna-on-primary"><Icon name="emoji_events" className="text-xs" />Chiến thắng</span>}
        </div>
        <div className="min-w-0">
          <p className="luna-num text-xs text-luna-body">Lô #{lot.auction.lot_number ?? lot.auction.auction_id}{lot.auction.auction_name ? ` • ${lot.auction.auction_name}` : ''}</p>
          <h2 className="mt-1 line-clamp-2 text-lg font-semibold text-luna-text sm:text-xl">{lot.name}</h2>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-luna-body">
            <span className="flex items-center gap-1"><Icon name="gavel" className="text-sm" />Kết thúc: <strong className="text-luna-text">{relativeDay(lot.auction.end_time, true)}</strong></span>
            {lot.won && <span className="flex items-center gap-1"><Icon name="badge" className="text-sm" />Giá thắng: <strong className="luna-num text-luna-text">{money(lot.winningBid)}</strong></span>}
          </div>
        </div>
      </div>
      {lot.won && awaitingSeller && (
        <div className="relative max-w-sm shrink-0 rounded-luna-sm border border-luna-warning/50 bg-luna-warning/10 px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-warning">Chưa tính giờ thanh toán</p>
          <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="pending" className="text-xl text-luna-warning" />Chờ người bán bổ sung thông tin</p>
          <p className="mt-1 text-[11px] leading-relaxed text-luna-body">Người bán đang bổ sung số đo đóng gói để tính phí GHN. Hạn {PAY_HOURS}h chỉ bắt đầu khi thông tin đủ; bạn sẽ nhận email báo. Cọc vẫn được giữ.</p>
        </div>
      )}
      {lot.won && due && (
        <div className={`relative shrink-0 rounded-luna-sm border px-5 py-4 ${dueLeft?.done ? 'border-luna-danger/50 bg-luna-danger-fill/50' : 'border-luna-primary/40 bg-luna-primary/10'}`}>
          <p className={`text-[11px] font-semibold uppercase tracking-wider ${dueLeft?.done ? 'text-luna-danger' : 'text-luna-primary-soft'}`}>Hạn thanh toán còn</p>
          <p className="luna-num mt-1 flex items-center gap-2 text-3xl font-bold text-luna-text">
            <Icon name="hourglass_top" className="text-2xl text-luna-primary-soft" />
            {dueLeft ? (dueLeft.done ? 'Đã quá hạn' : `${pad2(dueLeft.h)}:${pad2(dueLeft.m)}:${pad2(dueLeft.s)}`) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-luna-body">Hạn chót: {relativeDay(due, true)} ({PAY_HOURS}h {lot.auction.payment_due_at && Date.parse(lot.auction.payment_due_at) !== Date.parse(lot.auction.end_time) + PAY_HOURS * 3_600_000 ? 'kể từ khi đủ thông tin' : 'sau khi chốt'})</p>
        </div>
      )}
    </section>
  )
}
