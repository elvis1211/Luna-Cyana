import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Banner, Pill } from '../buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../buyer/buyerStyles'
import { money } from '../guest/lunaFormat'
import { Icon } from '../common/Icon'
import { OrderStatusPills } from './orderStatus'
import { ORDER_STATUS_LABEL, shippingAddressLine } from './orderLabels'
import { directOrderService } from '../../services/directOrderService'
import { getErrorMessage } from '../../services/apiError'
import { ConfirmReceivedButton } from './ConfirmReceivedButton'
import type { ApiOrder } from '../../types/order'
import type { LifecycleAction, OrderLifecycle } from '../../types/directOrder'
import { returnService } from '../../services/returnService'
import type { PartyComplaint } from '../../services/api/returnApi'
import { returnStage } from '../returns/returnStage'

const at = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')
const passed = (iso: string | null | undefined) => !!iso && Date.parse(iso) < Date.now()

function Line({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-luna-body">{label}</span>
      <span className={`luna-num ${strong ? 'text-base font-bold text-luna-primary' : 'font-semibold text-luna-text'}`}>{value}</span>
    </div>
  )
}

/** Hộp nhập lý do dùng cho từ chối / huỷ / yêu cầu huỷ */
function ReasonForm({ label, confirmText, danger, note, onSubmit, onCancel, busy }: {
  label: string; confirmText: string; danger?: boolean; note?: ReactNode; busy: boolean
  onSubmit: (reason: string) => void; onCancel: () => void
}) {
  const [reason, setReason] = useState('')
  return (
    <form className="flex flex-col gap-2 rounded-luna-sm border border-luna-line bg-luna-surface/60 p-3" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) onSubmit(reason.trim()) }}>
      <label htmlFor="lifecycle-reason" className="text-xs font-semibold text-luna-text">{label}</label>
      <textarea id="lifecycle-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500}
        className="w-full rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-sm text-luna-input-ink outline-none focus:border-luna-primary" />
      {note}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={`${btnGhost} flex-1`}>Đóng</button>
        <button type="submit" disabled={busy || !reason.trim()} className={`${danger ? 'inline-flex items-center justify-center gap-2 rounded-full bg-luna-danger px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary disabled:opacity-40' : btnPrimary} flex-1`}>{confirmText}</button>
      </div>
    </form>
  )
}

const PENALTY_TEXT = (p: string | null) => {
  if (p === null) return 'Đã quá hạn huỷ.'
  if (p === 'NONE') return 'Huỷ trong 24 giờ đầu: không bị trừ điểm uy tín.'
  const points = p.replace('LATE_CANCEL_', '')
  return `Huỷ sau 24 giờ: bị trừ ${points} điểm uy tín, trừ khi Support xác nhận lý do bất khả kháng.`
}

/**
 * Chi tiết và thao tác của một đơn Mua trên sàn (v0.8 mục 4.2-4.3), dùng cho Buyer và Seller.
 * Seller: xác nhận / từ chối trong 1 giờ, tạo vận đơn GHN trong 48 giờ, huỷ (trừ điểm sau 24 giờ), trả lời yêu cầu huỷ.
 * Buyer: yêu cầu huỷ trước khi GHN lấy hàng, thanh toán lại VNPAY trong hạn giữ hàng, yêu cầu trả hàng sau khi giao.
 */
const NO_SALE_STATUSES = ['CANCELLED', 'RETURNED', 'FAILED', 'EXPIRED']

export function DirectOrderView({ order, role, onChanged }: { order: ApiOrder; role: 'BUYER' | 'SELLER'; onChanged: () => void }) {
  const [life, setLife] = useState<OrderLifecycle | null>(null)
  const [open, setOpen] = useState<LifecycleAction | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const id = order.order_id
  const [returns, setReturns] = useState<PartyComplaint[]>([])

  useEffect(() => {
    let alive = true
    const load = role === 'BUYER' ? directOrderService.buyerLifecycle : directOrderService.sellerLifecycle
    load(id).then((l) => { if (alive) setLife(l) }).catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [id, role, order.order_status])

  const run = async (fn: () => Promise<OrderLifecycle | unknown>, done: string) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const res = await fn()
      if (res && typeof res === 'object' && 'available_actions' in res) setLife(res as OrderLifecycle)
      setOpen(null)
      setNotice(done)
      onChanged()
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const retryPay = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await directOrderService.retryPayment(id)
      if (r.payment_url) window.location.assign(r.payment_url)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  // Đơn có trả hàng: lấy tiến trình từ khiếu nại của đơn (Buyer / Seller đều xem được của mình)
  const hasReturn = order.order_status === 'RETURN_REQUESTED' || order.payment_status === 'REFUNDED'
  useEffect(() => {
    if (!hasReturn) return
    let alive = true
    const load = role === 'BUYER' ? returnService.myComplaints() : returnService.sellerComplaints()
    load.then((r) => { if (alive) setReturns(r.data.filter((c) => c.order_id === id && c.status !== 'REJECTED' && c.status !== 'CLOSED')) }).catch(() => {})
    return () => { alive = false }
  }, [hasReturn, id, role])
  const ret = returns[0] ?? null
  const stage = ret ? returnStage({ status: ret.status, accepted_at: ret.decision?.at ?? null, shipped_back_at: ret.shipped_back_at, received_at: ret.returned_at, condition_ok: ret.return_condition_ok }, role) : null

  const can = (a: LifecycleAction) => !!life?.available_actions.includes(a)
  const vnpayWaiting = role === 'BUYER' && order.order_status === 'PAYMENT_PENDING' && order.payment_method === 'VNPAY'
  // Đơn kết thúc mà không bán được (huỷ, trả hàng, thất bại, hết hạn): không còn doanh thu dự kiến hay mốc 7 ngày
  const closedNoSale = NO_SALE_STATUSES.includes(String(order.order_status))

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
        <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="luna-num text-xs text-luna-body">Mã đơn {order.order_id} · đặt lúc {at(order.order_time)}</p>
              <h2 className="mt-1 text-lg font-semibold text-luna-text">Đơn Mua trên sàn</h2>
            </div>
            <OrderStatusPills order={order} />
          </div>
          <ul className="mt-4 divide-y divide-luna-line/60">
            {order.items.map((it) => (
              <li key={it.product_id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-luna-text">{it.product_name}</span>
                  <span className="luna-num text-xs text-luna-body">{it.quantity} × {money(it.unit_price)}</span>
                </span>
                <span className="luna-num font-semibold text-luna-text">{money(it.line_total)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-col gap-1.5 border-t border-luna-line/60 pt-3">
            <Line label="Tiền hàng" value={money(order.subtotal_amount)} />
            {order.shipping_fee != null && <Line label="Phí vận chuyển GHN" value={money(order.shipping_fee)} />}
            {/* UI-02: nợ phí ship của lần từ chối nhận COD trước, đã cộng vào tổng của đơn này */}
            {!!order.debt_collected && order.debt_collected > 0 && (
              <Line label={role === 'BUYER' ? 'Nợ phí ship lần từ chối nhận trước' : 'Nợ cũ của người mua (thu hộ sàn, không tính cho bạn)'} value={money(order.debt_collected)} />
            )}
            {order.total_amount != null && <Line label={role === 'BUYER' ? 'Tổng thanh toán' : 'Buyer thanh toán'} value={money(order.total_amount)} strong />}
            {role === 'SELLER' && order.platform_fee != null && !closedNoSale && (
              <>
                <Line label="Phí nền tảng (6% + 3.000đ)" value={`−${money(order.platform_fee)}`} />
                <Line label="Bạn dự kiến nhận" value={money(order.subtotal_amount - order.platform_fee)} />
              </>
            )}
            {role === 'SELLER' && closedNoSale && (
              <p className="text-xs text-luna-body">Đơn đã kết thúc ({ORDER_STATUS_LABEL[String(order.order_status)]?.label ?? order.order_status}), không phát sinh doanh thu.</p>
            )}
          </div>
        </section>

        {order.shipping_address && (
          <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 text-sm">
            <h3 className="flex items-center gap-2 font-semibold text-luna-text"><Icon name="location_on" className="text-lg text-luna-primary" />Giao tới</h3>
            <p className="mt-2 text-luna-text">{order.shipping_address.receiver_name} · {order.shipping_address.receiver_phone}</p>
            <p className="text-luna-body">{shippingAddressLine(order.shipping_address)}</p>
          </section>
        )}
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:col-span-5">
        {life && (
          <section className="flex flex-col gap-3 rounded-luna border border-luna-primary/30 bg-luna-elevated/60 p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="schedule" className="text-lg text-luna-primary" />Các mốc của đơn</h3>
            <ol className="flex flex-col gap-2 text-sm">
              <Milestone done={!!life.confirmed_at} late={!life.confirmed_at && passed(life.confirm_deadline)} label="Người bán xác nhận"
                value={life.confirmed_at ? at(life.confirmed_at) : `Trước ${at(life.confirm_deadline)} (quá hạn thì tự xác nhận)`} />
              <Milestone done={!!life.waybill_code} late={!life.waybill_code && passed(life.waybill_deadline)} label="Tạo vận đơn GHN"
                value={life.waybill_code ? `${life.waybill_code} · ${at(life.waybill_created_at)}` : `Trước ${at(life.waybill_deadline)}`} />
              <Milestone done={!!life.picked_up_at} label="GHN lấy hàng" value={life.picked_up_at ? at(life.picked_up_at) : 'Chưa lấy'} />
            </ol>
            {life.auto_cancel_at && (
              <p className="text-xs text-luna-body">Chưa có vận đơn tới <span className="luna-num font-semibold text-luna-text">{at(life.auto_cancel_at)}</span> thì đơn tự huỷ và hoàn 100% cho người mua.</p>
            )}
            {role === 'SELLER' && life.waybill_warning && !life.waybill_code && (
              <Banner tone="alert" icon="warning">Đã quá 48 giờ mà chưa tạo vận đơn. Tạo ngay để tránh đơn bị tự huỷ và trừ điểm uy tín.</Banner>
            )}
            {life.cancel_request_status === 'PENDING' && (
              <Banner tone="warn" icon="pending">{role === 'SELLER' ? 'Người mua yêu cầu huỷ đơn. Hãy đồng ý hoặc từ chối.' : 'Yêu cầu huỷ đang chờ người bán trả lời.'}</Banner>
            )}
            {life.cancel_penalty_status === 'PENDING_REVIEW' && <Banner tone="info" icon="support_agent">Support đang xem xét lý do huỷ bất khả kháng.</Banner>}
          </section>
        )}

        {ret && stage && (
          <section className="flex flex-col gap-3 rounded-luna border border-luna-warning/40 bg-luna-elevated/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="assignment_return" className="text-lg text-luna-warning" />Trả hàng</h3>
              <Pill tone={stage.tone}>{stage.label}</Pill>
            </div>
            <ol className="flex flex-col gap-2 text-sm">
              <Milestone done label="Người mua yêu cầu trả" value={`${at(ret.created_at)}${ret.quantity ? ` · ${ret.quantity} sản phẩm` : ''}`} />
              <Milestone done={ret.status !== 'NEW'} label="CSKH chấp thuận" value={ret.status === 'NEW' ? 'Đang xem xét' : at(ret.decision?.at)} />
              <Milestone done={!!ret.shipped_back_at} label="Người mua giao hàng cho GHN"
                value={ret.shipped_back_at ? `${ret.ship_back_tracking ? `${ret.ship_back_tracking} · ` : ''}${at(ret.shipped_back_at)}` : ret.ship_back_by ? `Trước ${at(ret.ship_back_by)}` : 'Chưa gửi'} />
              {ret.return_to === 'SELLER' && (
                <Milestone done={!!ret.returned_at && ret.return_condition_ok !== false} late={ret.return_condition_ok === false} label="Người bán nhận hàng trả"
                  value={ret.returned_at ? `${at(ret.returned_at)}${ret.return_condition_ok === false ? ' · báo sai lệch' : ''}` : 'Chưa nhận'} />
              )}
              <Milestone done={ret.status === 'REFUNDED'} label="Hoàn tiền cho người mua" value={ret.status === 'REFUNDED' ? 'Đã hoàn' : 'Chờ Tài chính hoàn tiền'} />
            </ol>
            <p className="text-xs text-luna-body">{stage.note}</p>
            <Link to={role === 'BUYER' ? '/buyer/returns' : '/seller/tra-hang'} className={`${btnGhost} w-full`}><Icon name="open_in_new" className="text-base" />Xem chi tiết trả hàng</Link>
          </section>
        )}

        <section className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-elevated/60 p-5">
          <h3 className="text-sm font-semibold text-luna-text">Thao tác</h3>
          {vnpayWaiting && (
            <>
              <p className="text-xs text-luna-body">Đơn đang giữ hàng chờ thanh toán VNPAY{order.payment_deadline ? ` tới ${at(order.payment_deadline)}` : ''}.</p>
              <button type="button" onClick={() => void retryPay()} disabled={busy} className={`${btnPrimary} w-full`}><Icon name="payments" className="text-base" />Thanh toán VNPAY</button>
            </>
          )}
          {role === 'SELLER' && can('CONFIRM') && (
            <button type="button" disabled={busy} onClick={() => void run(() => directOrderService.confirm(id), 'Đã xác nhận đơn.')} className={`${btnPrimary} w-full`}><Icon name="task_alt" className="text-base" />Xác nhận đơn</button>
          )}
          {role === 'SELLER' && can('CREATE_WAYBILL') && (
            <button type="button" disabled={busy} onClick={() => void run(() => directOrderService.createWaybill(id), 'Đã tạo vận đơn GHN.')} className={`${btnPrimary} w-full`}><Icon name="local_shipping" className="text-base" />Tạo vận đơn GHN</button>
          )}
          {role === 'SELLER' && can('REJECT') && (open === 'REJECT'
            ? <ReasonForm label="Lý do từ chối đơn" confirmText="Từ chối" danger busy={busy} note={<p className="text-xs text-luna-body">Từ chối trong 1 giờ đầu: hoàn 100% cho người mua, không trừ điểm.</p>}
                onCancel={() => setOpen(null)} onSubmit={(r) => void run(() => directOrderService.reject(id, r), 'Đã từ chối đơn.')} />
            : <button type="button" disabled={busy} onClick={() => setOpen('REJECT')} className={`${btnGhost} w-full`}>Từ chối đơn</button>)}
          {role === 'SELLER' && can('CANCEL') && (open === 'CANCEL'
            ? <ReasonForm label="Lý do huỷ đơn" confirmText="Huỷ đơn" danger busy={busy} note={<p className="text-xs text-luna-body">{PENALTY_TEXT(life?.seller_cancel_penalty_now ?? null)}</p>}
                onCancel={() => setOpen(null)} onSubmit={(r) => void run(() => directOrderService.cancelBySeller(id, r), 'Đã huỷ đơn.')} />
            : <button type="button" disabled={busy} onClick={() => setOpen('CANCEL')} className={`${btnGhost} w-full`}>Huỷ đơn</button>)}
          {role === 'SELLER' && can('RESPOND_CANCEL_REQUEST') && (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => void run(() => directOrderService.respondCancelRequest(id, true, ''), 'Đã đồng ý huỷ, người mua được hoàn 100%.')} className={btnPrimary}>Đồng ý huỷ</button>
              <button type="button" disabled={busy} onClick={() => void run(() => directOrderService.respondCancelRequest(id, false, ''), 'Đã từ chối yêu cầu huỷ.')} className={btnGhost}>Từ chối huỷ</button>
            </div>
          )}
          {role === 'BUYER' && can('REQUEST_CANCEL') && (open === 'REQUEST_CANCEL'
            ? <ReasonForm label="Lý do muốn huỷ" confirmText="Gửi yêu cầu" busy={busy} note={<p className="text-xs text-luna-body">Người bán đồng ý thì đơn huỷ và bạn được hoàn 100%. Sau khi GHN lấy hàng thì không huỷ được, chỉ còn trả hàng.</p>}
                onCancel={() => setOpen(null)} onSubmit={(r) => void run(() => directOrderService.requestCancel(id, r), 'Đã gửi yêu cầu huỷ.')} />
            : <button type="button" disabled={busy} onClick={() => setOpen('REQUEST_CANCEL')} className={`${btnGhost} w-full`}>Yêu cầu huỷ đơn</button>)}
          {role === 'BUYER' && order.order_status === 'DELIVERED' && (
            <ConfirmReceivedButton orderId={id} onDone={() => { setNotice('Đã xác nhận nhận hàng, đơn đã hoàn tất.'); onChanged() }} />
          )}
          {role === 'BUYER' && order.order_status === 'DELIVERED' && order.items[0] && (
            <Link to={`/buyer/tra-hang/moi?order=${encodeURIComponent(id)}&product=${encodeURIComponent(order.items[0].product_id)}`} className={`${btnGhost} w-full`}><Icon name="assignment_return" className="text-base" />Yêu cầu trả hàng</Link>
          )}
          {!vnpayWaiting && (life?.available_actions.length ?? 0) === 0 && !(role === 'BUYER' && order.order_status === 'DELIVERED') && (
            <p className="text-xs text-luna-body">Không có thao tác nào ở trạng thái hiện tại.</p>
          )}
          {notice && <p role="status" className="rounded-luna-sm border border-luna-success/40 bg-luna-success/10 p-2.5 text-xs text-luna-success">{notice}</p>}
          {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-2.5 text-xs text-luna-danger">{error}</p>}
        </section>
        {!closedNoSale && !ret && (
          <Pill tone="mute" icon="info">{role === 'BUYER'
            ? 'Trả hàng được trong 7 ngày kể từ khi giao thành công. Không xác nhận thì hết 7 ngày đơn tự hoàn tất'
            : 'Tiền về sau 7 ngày giữ tiền nếu không có Return, hoặc ngay khi người mua xác nhận đã nhận hàng'}</Pill>
        )}
      </aside>
    </div>
  )
}

function Milestone({ done, late, label, value }: { done: boolean; late?: boolean; label: string; value: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon name={done ? 'check_circle' : late ? 'error' : 'radio_button_unchecked'} className={`mt-0.5 text-base ${done ? 'text-luna-success' : late ? 'text-luna-danger' : 'text-luna-body'}`} />
      <span className="min-w-0">
        <span className="block font-semibold text-luna-text">{label}</span>
        <span className="luna-num block text-xs text-luna-body">{value}</span>
      </span>
    </li>
  )
}
