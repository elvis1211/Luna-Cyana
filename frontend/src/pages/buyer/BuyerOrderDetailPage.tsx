import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Pill } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { addressLine, sessionFor } from '../../components/buyer/checkout/checkoutFlow'
import { ORDER_STATE, loadOrder, payHref } from '../../components/buyer/orders/orderData'
import { Ledger } from '../../components/buyer/room/RoomDialogs'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { getSession, getShipment } from '../../services/paymentService'
import type { CheckoutSession } from '../../types/payment'
import { OrderStatusPills } from '../../components/orders/orderStatus'
import { shippingAddressLine } from '../../components/orders/orderLabels'
import { ConfirmReceivedButton } from '../../components/orders/ConfirmReceivedButton'

type Shipment = { status: string; tracking_number: string | null; last_error: string | null; warehouse_name: string | null }
const METHOD_LABEL: Record<string, string> = { vnpay: 'VNPAY', wallet: 'Ví Luna Cyana' }
const full = (iso?: string) => (iso ? new Date(iso).toLocaleString('vi-VN') : '—')

/**
 * Chi tiết đơn (Chi_tiết_đơn_buyer.html) cho một phiên đã thắng: GET /bids/me (trạng thái cọc → thanh toán),
 * checkout hiện tại (biên nhận, địa chỉ, vận đơn GHN) nếu đúng lô này. Chưa có GET /orders/{id}.
 */
export function BuyerOrderDetailPage() {
  const { auctionId = '' } = useParams()
  return (
    <BuyerLayout title="Chi tiết đơn hàng">
      <Detail key={auctionId} auctionId={auctionId} />
    </BuyerLayout>
  )
}

function Detail({ auctionId }: { auctionId: string }) {
  const [reload, setReload] = useState(0)
  const order = useAsync(() => loadOrder(auctionId), `${auctionId}-${reload}`)
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [shipments, setShipments] = useState<Shipment[]>([])
  const o = order.data

  // Biên nhận / vận đơn chỉ có khi checkout gần nhất là của lô này
  useEffect(() => {
    if (!o || o.state !== 'PAID') return
    let alive = true
    getSession()
      .then(async (s) => {
        if (!alive || !sessionFor(s, o.bid.product_id) || s!.status !== 'paid') return
        setSession(s)
        const rows = await getShipment(s!.id).catch(() => [] as Shipment[])
        if (alive) setShipments(rows)
      })
      .catch(() => undefined)
    return () => { alive = false }
  }, [o])

  if (order.loading) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!o) {
    return (
      <EmptyBlock icon="search_off" title="Không tìm thấy đơn hàng" text={order.error || 'Đơn này không tồn tại hoặc không thuộc tài khoản của bạn.'}>
        <Link to="/buyer/orders" className={btnPrimary}>Về danh sách đơn đấu giá</Link>
      </EmptyBlock>
    )
  }

  const { bid, state } = o
  const st = ORDER_STATE[state]
  const real = o.apiOrder
  const tracking = shipments.find((s) => s.tracking_number)?.tracking_number
    ?? real?.shipments?.find((s) => s.tracking_number)?.tracking_number ?? null
  const receipt = session?.receipt
  // Trạng thái thật của đơn (GET /orders): sau khi giao / trả hàng thì tiến trình và nút thao tác theo đơn, không theo phiên
  const orderStatus = real?.order_status ?? ''
  const refunded = real?.payment_status === 'REFUNDED'
  const returning = ['RETURN_REQUESTED', 'RETURNING', 'RETURNED'].includes(orderStatus)
  const shippedOn = ['SHIPPED', 'SHIPPING', 'DELIVERED', 'COMPLETED'].includes(orderStatus) || returning
  const deliveredOn = ['DELIVERED', 'COMPLETED'].includes(orderStatus) || returning
  const address = session?.delivery?.address

  const steps: { icon: string; title: string; time?: string; text: string; state: 'done' | 'now' | 'next' | 'fail' }[] = [
    { icon: 'gavel', title: 'Thắng phiên đấu giá', time: full(bid.end_time), text: `Giá gõ búa ${money(o.price)}. Tiền cọc ${money(bid.deposit.required_amount)} được giữ để cấn trừ.`, state: 'done' },
    state === 'PAID'
      ? { icon: 'payments', title: 'Đã thanh toán', time: receipt ? full(receipt.paidAt) : undefined, text: 'Phần còn lại đã được thanh toán, tiền cọc đã cấn trừ.', state: 'done' }
      : state === 'AWAITING' && o.awaitingSeller
        ? { icon: 'hourglass_top', title: 'Chờ người bán bổ sung thông tin', text: 'Người bán đang bổ sung số đo đóng gói để tính phí giao hàng. Hạn thanh toán chỉ bắt đầu khi thông tin đủ; tiền cọc vẫn được giữ.', state: 'now' }
      : state === 'AWAITING'
        ? { icon: 'payments', title: 'Chờ thanh toán', time: `Hạn: ${full(o.dueAt)}`, text: 'Thanh toán phần còn lại trước hạn để giữ quyền sở hữu.', state: 'now' }
        : { icon: 'timer_off', title: state === 'CANCELLED' ? 'Đơn đã huỷ' : 'Quá hạn thanh toán', time: `Hạn: ${full(o.dueAt)}`, text: state === 'CANCELLED' ? 'Tiền cọc đã được hoàn về ví.' : 'Tiền cọc bị giữ lại theo quy định.', state: 'fail' },
    {
      icon: 'inventory_2',
      title: 'Tạo vận đơn GHN',
      text: tracking ? `Mã vận đơn: ${tracking}` : shippedOn ? 'Kho đã bàn giao cho đơn vị vận chuyển.' : state === 'PAID' ? 'Người bán / kho đang chuẩn bị đóng gói.' : 'Sau khi thanh toán.',
      state: tracking || shippedOn ? 'done' : state === 'PAID' ? 'now' : 'next',
    },
    {
      icon: 'local_shipping',
      title: deliveredOn ? 'Đã giao hàng' : 'Đang giao & đã giao',
      text: deliveredOn ? 'Đơn vị vận chuyển đã giao hàng cho bạn.' : shippedOn ? 'Đơn vị vận chuyển đang giao tới địa chỉ của bạn.' : 'Trạng thái giao hàng sẽ hiển thị khi hệ thống đồng bộ với GHN.',
      state: deliveredOn ? 'done' : shippedOn ? 'now' : 'next',
    },
    ...(returning
      ? [{
          icon: 'assignment_return',
          title: orderStatus === 'RETURNED' ? 'Đã trả hàng' : 'Đang trả hàng',
          text: refunded ? 'Hàng đã trả, tiền đã hoàn vào Ví Luna Cyana.' : 'Yêu cầu trả hàng đang được xử lý; tiền hoàn sau khi hàng về.',
          state: orderStatus === 'RETURNED' || refunded ? ('done' as const) : ('now' as const),
        }]
      : []),
  ]

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1.5 text-xs text-luna-body">
        <Link to="/buyer/home" className="hover:text-luna-primary">Tài khoản</Link><span>/</span>
        <Link to="/buyer/orders" className="hover:text-luna-primary">Đơn đấu giá</Link><span>/</span>
        <span className="text-luna-text">Đơn #{bid.auction_id}</span>
      </nav>

      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="flex flex-wrap gap-2">
            <Pill tone="cyan" icon="gavel">Đơn đấu giá</Pill>
            {real ? <OrderStatusPills order={real} /> : <Pill tone={st.tone} icon={st.icon}>{st.label}</Pill>}
          </div>
          <h1 className="mt-3 text-3xl font-semibold text-luna-text">Chi tiết đơn hàng <span className="luna-num text-luna-primary">#{session?.orderId ?? bid.auction_id}</span></h1>
          <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-luna-body">
            <span>Ngày chốt: <strong className="text-luna-text">{relativeDay(bid.end_time, true)}</strong></span>
            <span>Mã phiên: <strong className="luna-num text-luna-text">{bid.auction_id}</strong></span>
          </p>
        </div>
        <Link to="/buyer/orders" className={btnGhost}><Icon name="arrow_back" className="text-base" />Quay lại Đơn đấu giá</Link>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          {/* Tiến trình */}
          <Card icon="timeline" title="Tiến trình đơn hàng">
            <ol className="relative flex flex-col gap-5 border-l border-luna-line pl-6">
              {steps.map((s) => {
                const dot = s.state === 'done' ? 'bg-luna-success text-luna-on-primary' : s.state === 'now' ? 'bg-luna-primary text-luna-on-primary ring-4 ring-luna-primary/20' : s.state === 'fail' ? 'bg-luna-danger text-luna-on-primary' : 'bg-luna-elevated text-luna-body'
                return (
                  <li key={s.title} className={`relative ${s.state === 'next' ? 'opacity-60' : ''}`}>
                    <span className={`absolute -left-[37px] grid size-7 place-items-center rounded-full ${dot}`}><Icon name={s.state === 'done' ? 'check' : s.icon} className="text-base" /></span>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-luna-text">{s.title}</h3>
                      {s.state === 'now' && <span className="rounded-full bg-luna-primary/15 px-2 py-0.5 text-[10px] font-bold text-luna-primary">Hiện tại</span>}
                    </div>
                    {s.time && <p className="luna-num mt-0.5 text-xs text-luna-body">{s.time}</p>}
                    <p className="mt-1 text-sm text-luna-body">{s.text}</p>
                  </li>
                )
              })}
            </ol>
          </Card>

          {/* Sản phẩm */}
          <Card icon="inventory_2" title="Thông tin hiện vật đấu giá">
            <div className="flex flex-col gap-4 sm:flex-row">
              <Link to={`/auction/${encodeURIComponent(bid.auction_id)}`} className="size-28 shrink-0 overflow-hidden rounded-luna-sm bg-luna-card"><FallbackImg src={bid.image_url} categoryName="" alt="" /></Link>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-semibold text-luna-text">{bid.product_name}</h3>
                <p className="mt-1 text-xs text-luna-body">Mã sản phẩm: <span className="luna-num text-luna-text">{bid.product_id}</span> · Số lượng: <strong className="text-luna-text">1</strong></p>
                <div className="mt-3 flex items-baseline justify-between gap-3 rounded-luna-sm border border-luna-line bg-luna-surface/50 px-4 py-3">
                  <span className="text-sm text-luna-body">Giá gõ búa</span>
                  <span className="luna-num text-xl font-bold text-luna-primary">{money(o.price)}</span>
                </div>
              </div>
            </div>
          </Card>
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-5">
          {state === 'AWAITING' && o.awaitingSeller && (
            <section className="rounded-luna border border-luna-primary/40 bg-luna-primary/10 p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-luna-primary-soft"><Icon name="hourglass_top" className="text-lg" />Chờ người bán bổ sung thông tin</p>
              <p className="mt-2 text-sm text-luna-body">Chưa tính giờ thanh toán. Khi người bán bổ sung đủ số đo đóng gói, bạn sẽ nhận email báo hạn thanh toán. Tiền cọc vẫn được giữ.</p>
            </section>
          )}
          {state === 'AWAITING' && !o.awaitingSeller && (
            <section className="rounded-luna border border-luna-primary/40 bg-luna-primary/10 p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-luna-primary-soft"><Icon name="timer" className="text-lg" />Chờ thanh toán</p>
              <p className="mt-2 text-sm text-luna-body">Hạn chót <strong className="luna-num text-luna-text">{full(o.dueAt)}</strong>. Quá hạn sẽ mất tiền cọc.</p>
              <Link to={payHref(bid.auction_id)} className={`${btnPrimary} mt-4 w-full`}><Icon name="account_balance_wallet" className="text-base" />Thanh toán ngay</Link>
            </section>
          )}

          <Card icon="local_shipping" title="Vận chuyển GHN">
            <Row k="Đơn vị vận chuyển" v="GHN Express" />
            <Row k="Mã vận đơn" v={tracking ? <span className="luna-num font-mono">{tracking}</span> : '—'} />
            <p className="mt-2 text-xs text-luna-body">{tracking ? 'Tra cứu hành trình trên GHN bằng mã vận đơn.' : state === 'PAID' ? 'Mã vận đơn hiển thị khi GHN tạo đơn giao.' : 'Có sau khi thanh toán.'}</p>
          </Card>

          <Card icon="location_on" title="Địa chỉ nhận hàng">
            {real?.shipping_address ? (
              <div className="text-sm text-luna-body">
                <p className="font-semibold text-luna-text">{real.shipping_address.receiver_name} · <span className="luna-num font-normal">{real.shipping_address.receiver_phone}</span></p>
                <p className="mt-1">{shippingAddressLine(real.shipping_address)}</p>
              </div>
            ) : address ? (
              <div className="text-sm text-luna-body">
                <p className="font-semibold text-luna-text">{address.name} · <span className="luna-num font-normal">{address.phone}</span></p>
                <p className="mt-1">{addressLine(address)}</p>
              </div>
            ) : <p className="text-sm text-luna-body">{state === 'PAID' ? 'Địa chỉ đã chọn lúc thanh toán (chưa có API tra lại theo đơn).' : 'Chọn khi thanh toán.'}</p>}
          </Card>

          <Card icon="receipt_long" title="Thanh toán & chi phí">
            {receipt && session ? (
              <>
                <Row k="Phương thức" v={METHOD_LABEL[receipt.method] ?? receipt.method} />
                <Row k="Mã giao dịch" v={<span className="break-all font-mono text-xs">{receipt.paymentId}</span>} />
                <Row k="Thời gian" v={full(receipt.paidAt)} />
                <div className="mt-3">
                  <Ledger
                    rows={[
                      { label: 'Giá gõ búa', value: money(session.subtotal) },
                      { label: 'Tiền cọc cấn trừ', value: `− ${money(session.depositCredit)}`, tone: 'text-luna-success' },
                      { label: 'Thuế VAT', value: money(session.tax) },
                      { label: 'Phí giao hàng GHN', value: money(receipt.shipping) },
                      { label: 'Tổng đã thanh toán', value: money(receipt.total), tone: 'text-luna-primary', strong: true },
                    ]}
                  />
                </div>
              </>
            ) : (
              <Ledger
                rows={[
                  { label: 'Giá gõ búa', value: money(o.price) },
                  { label: 'Tiền cọc', value: money(bid.deposit.required_amount) },
                  {
                    label: 'Trạng thái',
                    value: refunded ? 'Đã hoàn tiền' : st.label,
                    tone: refunded ? 'text-luna-body' : state === 'PAID' ? 'text-luna-success' : state === 'AWAITING' ? 'text-luna-primary-soft' : 'text-luna-danger',
                  },
                ]}
              />
            )}
          </Card>

          <div className="flex flex-col gap-2">
            {/* Hàng đã tới: xác nhận sớm, hoặc để hệ thống tự hoàn tất sau 7 ngày */}
            {real?.order_status === 'DELIVERED' && <ConfirmReceivedButton orderId={real.order_id} onDone={() => setReload((n) => n + 1)} />}
            {/* Đơn đã hoàn tất (Buyer xác nhận hoặc hết 7 ngày) thì không trả hàng được nữa */}
            {/* Trả hàng chỉ mở khi đơn đã giao (trong hạn 7 ngày backend kiểm); đã trả / đã hoàn thì không còn nút */}
            {state === 'PAID' && orderStatus === 'DELIVERED' && !refunded && <Link to={`/buyer/orders/${encodeURIComponent(bid.auction_id)}/tra-hang`} className={`${btnGhost} w-full`}><Icon name="assignment_return" className="text-base" />Yêu cầu trả hàng</Link>}
            {real?.order_status === 'COMPLETED' && <p className="flex items-center gap-1.5 text-xs text-luna-success"><Icon name="task_alt" className="text-sm" />Đơn đã hoàn tất.</p>}
            <Link to="/huong-dan" className={`${btnGhost} w-full`}><Icon name="support_agent" className="text-base" />Liên hệ hỗ trợ</Link>
          </div>
        </aside>
      </div>
    </div>
  )
}

function Card({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] sm:p-6">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name={icon} className="text-xl text-luna-primary" />{title}</h2>
      {children}
    </section>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex items-start justify-between gap-3 py-1 text-sm"><span className="text-luna-body">{k}</span><span className="text-right text-luna-text">{v}</span></div>
}
