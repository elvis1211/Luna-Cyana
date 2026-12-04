import { Link, useParams } from 'react-router-dom'
import type { ReactNode } from 'react'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, Pill } from '../../components/buyer/BuyerUi'
import { btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { Ledger } from '../../components/buyer/room/RoomDialogs'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { hmsLeft, money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { sellerAuctionHref } from '../../components/seller/dashboard/dashboardData'
import { OrderStatusPills } from '../../components/orders/orderStatus'
import { ORDER_SOURCE_LABEL, shippingAddressLine } from '../../components/orders/orderLabels'
import { PAY_HOURS, SALE_STATE, toSale, withOrderDetail } from '../../components/seller/orders/sellerOrderData'
import type { Sale } from '../../components/seller/orders/sellerOrderData'
import { useNow } from '../../hooks/useNow'
import { sellerAuctionService } from '../../services/sellerAuctionService'
import { pad2 } from '../../utils/format'

/** Chi tiết đơn bán (Chi_tiết_đơn_seller.html) — một phiên đấu giá đã có người thắng */
export function SellerOrderDetailPage() {
  const { auctionId = '' } = useParams()
  return (
    <SellerLayout title="Chi tiết đơn bán">
      <Detail key={auctionId} auctionId={auctionId} />
    </SellerLayout>
  )
}

function Detail({ auctionId }: { auctionId: string }) {
  const res = useAsync(async () => withOrderDetail(toSale(await sellerAuctionService.getAuctionDetail(auctionId))), `sale-${auctionId}`)
  if (res.loading) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!res.data) {
    return (
      <EmptyBlock icon={res.error ? 'cloud_off' : 'search_off'} title={res.error ? 'Không tải được đơn bán' : 'Không có đơn bán cho phiên này'} text={res.error || 'Phiên chưa kết thúc hoặc không có người thắng.'}>
        <Link to="/seller/orders" className={btnPrimary}>Về đơn bán</Link>
      </EmptyBlock>
    )
  }
  return <View s={res.data} />
}

type StepState = 'done' | 'now' | 'todo' | 'fail'

// order_status sau khi kho bàn giao GHN (đơn chuyển SHIPPING) và sau khi GHN giao xong (DELIVERED trở đi)
const HANDED_OVER = new Set(['SHIPPING', 'SHIPPED', 'DELIVERED', 'COMPLETED', 'RETURN_REQUESTED', 'RETURNING', 'RETURNED'])
const DELIVERED = new Set(['DELIVERED', 'COMPLETED', 'RETURN_REQUESTED', 'RETURNING', 'RETURNED'])

function Step({ state, icon, title, time, children }: { state: StepState; icon: string; title: string; time?: string; children?: ReactNode }) {
  const dot = state === 'done' ? 'bg-luna-primary text-luna-on-primary' : state === 'now' ? 'bg-luna-surface text-luna-primary ring-2 ring-luna-primary' : state === 'fail' ? 'bg-luna-danger text-luna-on-primary' : 'bg-luna-elevated text-luna-body'
  const tag = state === 'done' ? 'Hoàn tất' : state === 'now' ? 'Hiện tại' : state === 'fail' ? 'Không hoàn tất' : 'Sắp diễn ra'
  return (
    <li className="relative pl-12">
      <span className={`absolute left-0 top-0 grid size-8 place-items-center rounded-full ${dot}`}><Icon name={state === 'done' ? 'check' : state === 'fail' ? 'close' : icon} className="text-base" /></span>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={`text-sm font-semibold ${state === 'todo' ? 'text-luna-body' : 'text-luna-text'}`}>{title}</h3>
        <span className={`text-[10px] font-bold uppercase tracking-wider ${state === 'now' ? 'text-luna-primary' : state === 'fail' ? 'text-luna-danger' : 'text-luna-muted'}`}>{tag}</span>
      </div>
      {time && <p className="text-xs text-luna-body">{time}</p>}
      {children && <div className="mt-1 text-sm leading-relaxed text-luna-body">{children}</div>}
    </li>
  )
}

function View({ s }: { s: Sale }) {
  const now = useNow(1000)
  const a = s.auction
  const st = SALE_STATE[s.state]
  const left = s.state === 'AWAITING' && !s.awaitingSeller ? hmsLeft(s.payDue, now) : null
  const paid = s.state === 'PAID'
  const failed = s.state === 'FORFEITED'
  const orderStatus = String(s.apiOrder?.order_status ?? '').toUpperCase()
  const handedOver = paid && HANDED_OVER.has(orderStatus)
  const delivered = paid && DELIVERED.has(orderStatus)
  const completed = orderStatus === 'COMPLETED'
  const tracking = s.apiOrder?.shipments?.find((x) => x.tracking_number)?.tracking_number ?? null

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">
        <Link to="/seller/dashboard" className="hover:underline">Kênh người bán</Link>
        <Icon name="chevron_right" className="text-sm text-luna-muted" />
        <Link to="/seller/orders" className="hover:underline">Đơn bán</Link>
        <Icon name="chevron_right" className="text-sm text-luna-muted" />
        <span>#{a.auction_id}</span>
      </nav>

      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Đơn bán #{a.auction_id}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="mute" icon="gavel">{s.apiOrder ? ORDER_SOURCE_LABEL[s.apiOrder.source_type] : 'Đấu giá'}</Pill>
          {s.apiOrder ? <OrderStatusPills order={s.apiOrder} /> : <Pill tone={st.tone} icon={st.icon}>{st.label}</Pill>}
          <span className="flex items-center gap-1 text-xs text-luna-body"><Icon name="schedule" className="text-sm" />Kết thúc phiên {relativeDay(a.end_time, true)}</span>
        </div>
      </header>

      {s.apiOrder?.shipping_address && (
        <section aria-label="Địa chỉ giao hàng" className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
          <h2 className="mb-2 flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="location_on" className="text-xl text-luna-primary" />Địa chỉ giao hàng</h2>
          <p className="text-sm font-semibold text-luna-text">{s.apiOrder.shipping_address.receiver_name} · <span className="luna-num font-normal">{s.apiOrder.shipping_address.receiver_phone}</span></p>
          <p className="mt-1 text-sm text-luna-body">{shippingAddressLine(s.apiOrder.shipping_address)}</p>
        </section>
      )}

      {s.state === 'AWAITING' && s.awaitingSeller && (
        <section className="flex items-start gap-3 rounded-luna border border-luna-primary/40 bg-luna-primary/10 p-5">
          <Icon name="straighten" className="shrink-0 text-3xl text-luna-primary-soft" />
          <div>
            <p className="text-lg font-semibold text-luna-text">Chờ bạn bổ sung số đo đóng gói</p>
            <p className="text-sm text-luna-body">Bạn cần bổ sung số đo đóng gói (khối lượng, dài, rộng, cao) để người thắng thanh toán. Hạn thanh toán chỉ bắt đầu tính khi bản bổ sung được duyệt.</p>
          </div>
        </section>
      )}
      {s.state === 'AWAITING' && left && (
        <section className="flex flex-col gap-4 rounded-luna border border-luna-primary/40 bg-luna-primary/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Icon name="hourglass_top" className="shrink-0 text-3xl text-luna-primary-soft" />
            <div>
              <p className="luna-num text-lg font-semibold text-luna-text">Hạn người thắng thanh toán: còn {pad2(left.h)}:{pad2(left.m)}:{pad2(left.s)}</p>
              <p className="text-sm text-luna-body">Quá {PAY_HOURS} giờ, cọc của người thắng bị tịch thu: bạn nhận 70%, sàn nhận 30%. Lô không chuyển cho người khác.</p>
            </div>
          </div>
        </section>
      )}
      {handedOver && !delivered && (
        <Banner tone="info" icon="local_shipping" title="Đã bàn giao cho GHN">
          Kiện hàng đang trên đường tới người mua{tracking ? <> · mã vận đơn <span className="luna-num font-semibold">{tracking}</span></> : null}.
        </Banner>
      )}
      {paid && !handedOver && (
        <Banner tone="info" icon="local_shipping" title="Chuẩn bị bàn giao cho GHN">
          Người mua đã thanh toán, hệ thống đã tự tạo vận đơn GHN. Đóng gói và bàn giao trong 48 giờ (tối đa 72 giờ). Quá 72 giờ đơn có thể bị huỷ, hoàn tiền người mua và bạn có thể bị trừ 20 điểm uy tín.
        </Banner>
      )}
      {failed && (
        <Banner tone="alert" icon="gavel" title="Người thắng không thanh toán đúng hạn">
          Cọc của người thắng bị tịch thu; bạn nhận 70% (≈ <span className="luna-num font-semibold">{money(s.forfeitShare)}</span>). Hiện vật vẫn thuộc quyền sở hữu của bạn.
        </Banner>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="alt_route" className="text-xl text-luna-primary" />Tiến trình đơn</h2>
            <ol className="relative flex flex-col gap-6 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-luna-line">
              <Step state="done" icon="gavel" title="Phiên kết thúc, có người thắng" time={relativeDay(a.end_time, true)}>
                Giá gõ búa <span className="luna-num font-semibold text-luna-text">{money(s.price)}</span>{s.buyer ? <> · người thắng {s.buyer}</> : null}
              </Step>
              <Step state={paid ? 'done' : failed ? 'fail' : 'now'} icon="payments" title="Người mua thanh toán" time={s.awaitingSeller ? 'Chưa tính giờ' : `Hạn ${relativeDay(s.payDue, true)}`}>
                {paid ? 'Đã thanh toán qua ví Luna Cyana hoặc VNPAY.' : failed ? 'Quá hạn thanh toán, cọc bị tịch thu.' : 'Đang chờ người thắng thanh toán phần còn lại sau khi cấn trừ cọc.'}
              </Step>
              {!failed && (
                <>
                  <Step state={handedOver ? 'done' : paid ? 'now' : 'todo'} icon="inventory_2" title="Đóng gói & bàn giao GHN">
                    {handedOver
                      ? <>Đã bàn giao cho GHN{tracking ? <> · mã vận đơn <span className="luna-num font-semibold text-luna-text">{tracking}</span></> : null}.</>
                      : 'Trong 48 giờ, tối đa 72 giờ kể từ khi người mua thanh toán.'}
                  </Step>
                  <Step state={delivered ? 'done' : handedOver ? 'now' : 'todo'} icon="local_shipping" title="Giao hàng tới người mua">
                    {delivered ? 'GHN đã giao hàng cho người mua.' : 'Người mua kiểm tra niêm phong trước khi ký nhận.'}
                  </Step>
                  <Step state={completed ? 'done' : delivered ? 'now' : 'todo'} icon="account_balance_wallet" title="Nhận tiền bán">
                    {completed ? 'Đơn đã hoàn tất, tiền bán được giải ngân cho bạn.' : 'Tiền được giữ 7 ngày sau khi giao; chuyển cho bạn nếu không có yêu cầu trả hàng.'}
                  </Step>
                </>
              )}
            </ol>
          </section>

          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="inventory_2" className="text-xl text-luna-primary" />Sản phẩm</h2>
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="aspect-square w-full shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated sm:w-40"><FallbackImg src={a.image_url} categoryName={a.category} alt={a.product_name} /></div>
              <div className="min-w-0">
                <p className="text-xs text-luna-body">{[a.category, a.brand].filter(Boolean).join(' · ')}</p>
                <h3 className="mt-1 text-xl font-semibold text-luna-text">{a.product_name}</h3>
                {a.description && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-luna-body">{a.description}</p>}
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-luna-body">Mã phiên</dt><dd className="luna-num text-luna-text">#{a.auction_id}</dd></div>
                  <div><dt className="text-xs text-luna-body">Số lượng</dt><dd className="luna-num text-luna-text">01</dd></div>
                </dl>
                <Link to={sellerAuctionHref(a.auction_id)} className="mt-3 inline-flex items-center gap-1 text-sm text-luna-primary hover:underline">Xem chi tiết phiên<Icon name="arrow_forward" className="text-base" /></Link>
              </div>
            </div>
          </section>

          {paid && (
            <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="security" className="text-xl text-luna-primary" />Hướng dẫn đóng gói</h2>
              <ol className="grid gap-3 sm:grid-cols-3">
                {[
                  { icon: 'photo_camera', t: 'Chụp ảnh hiện vật', d: 'Chụp các góc và số serial trước khi cho vào hộp, làm bằng chứng nếu có tranh chấp.' },
                  { icon: 'lock', t: 'Niêm phong', d: 'Dán tem niêm phong đè lên mép hộp để người mua kiểm tra khi nhận.' },
                  { icon: 'inventory_2', t: 'Hộp chống sốc', d: 'Thùng carton nhiều lớp, chèn xốp kín các mặt với hàng giá trị cao.' },
                ].map((x, i) => (
                  <li key={x.t} className="rounded-luna-sm border border-luna-line bg-luna-surface/50 p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold text-luna-text"><span className="luna-num grid size-6 place-items-center rounded-full bg-luna-primary/15 text-[11px] font-bold text-luna-primary">{i + 1}</span><Icon name={x.icon} className="text-lg text-luna-primary" />{x.t}</p>
                    <p className="mt-2 text-xs leading-relaxed text-luna-body">{x.d}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
            <h2 className="mb-4 text-base font-semibold text-luna-text">Giá trị đơn</h2>
            <Ledger
              rows={[
                { label: 'Giá gõ búa', value: money(s.price) },
                { label: 'Cọc của người thắng (ước tính)', value: money(s.deposit) },
                ...(failed
                  ? [{ label: 'Bạn nhận (70% cọc)', value: money(s.forfeitShare), tone: 'text-luna-primary', strong: true }]
                  : [{ label: paid ? 'Người mua đã trả' : 'Người mua cần trả', value: money(s.price), tone: 'text-luna-primary', strong: true }]),
              ]}
            />
            <p className="mt-3 text-xs leading-relaxed text-luna-body">Hoa hồng và phí dịch vụ được khấu trừ khi giải ngân, theo đề xuất ký gửi bạn đã đồng ý.</p>
          </section>
          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 text-sm leading-relaxed text-luna-body">
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-luna-text"><Icon name="person" className="text-lg text-luna-primary" />Người mua</h2>
            {s.buyer ?? 'Ẩn danh'}
            <p className="mt-1 text-xs">Thông tin giao hàng hiện khi hệ thống có dữ liệu đơn hàng.</p>
          </section>
        </aside>
      </div>
    </div>
  )
}
