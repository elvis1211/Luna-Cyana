import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pill, StatTile } from '../../buyer/BuyerUi'
import { btnPrimary, relativeDay } from '../../buyer/buyerStyles'
import { EmptyBlock } from '../../guest/LunaUi'
import { money } from '../../guest/lunaFormat'
import { useAsync } from '../../guest/useAsync'
import { Icon } from '../../common/Icon'
import { directSaleRevenue } from '../../../services/api/sellerRevenueApi'
import type { DirectRevenueOrder } from '../../../services/api/sellerRevenueApi'
import { sellerDirectOrderHref } from '../../../utils/directOrderPaths'
import { MonthBars } from './MonthBars'
import { returnStage } from '../../returns/returnStage'

const BUCKETS: { key: DirectRevenueOrder['bucket'] | ''; label: string }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'SOLD', label: 'Đã giao' },
  { key: 'IN_PROGRESS', label: 'Đang xử lý' },
  { key: 'RETURN', label: 'Trả hàng' },
  { key: 'EXPIRED', label: 'Hết hạn thanh toán' },
  { key: 'CANCELLED', label: 'Huỷ / giao thất bại' },
]

const PAYOUT: Record<string, { label: string; tone: 'ok' | 'warn' | 'cyan' | 'mute' | 'alert' }> = {
  RELEASED: { label: 'Đã vào ví', tone: 'ok' },
  ELIGIBLE: { label: 'Chờ giải ngân', tone: 'cyan' },
  NOT_ELIGIBLE: { label: 'Đang giữ 7 ngày', tone: 'warn' },
  ON_HOLD: { label: 'Tạm giữ', tone: 'alert' },
  CANCELLED: { label: 'Không giải ngân', tone: 'mute' },
}

const BUCKET_LABEL: Record<DirectRevenueOrder['bucket'], { label: string; tone: 'ok' | 'warn' | 'cyan' | 'mute' }> = {
  SOLD: { label: 'Đã giao', tone: 'ok' },
  IN_PROGRESS: { label: 'Đang xử lý', tone: 'cyan' },
  AWAITING_PAYMENT: { label: 'Chờ thanh toán VNPAY', tone: 'warn' },
  RETURN: { label: 'Trả hàng', tone: 'warn' },
  EXPIRED: { label: 'Hết hạn thanh toán', tone: 'mute' },
  CANCELLED: { label: 'Đã huỷ', tone: 'mute' },
}

const CLOSED_STATUS: Record<string, string> = {
  CANCELLED: 'Đã huỷ',
  EXPIRED: 'Hết hạn thanh toán',
  FAILED: 'Thanh toán thất bại',
  RETURNING: 'Giao thất bại · đang hoàn về',
  RETURNED: 'Giao thất bại · đã về',
}

const ACTOR: Record<string, string> = { BUYER: 'người mua', SELLER: 'bạn', SYSTEM: 'hệ thống', STAFF: 'Luna Cyana' }

/** Giải thích đơn không tính doanh thu: chuyện gì xảy ra và có phát sinh tiền không */
function closedNote(o: DirectRevenueOrder): string[] {
  const c = o.closed
  const lines: string[] = []
  if (o.order_status === 'EXPIRED') {
    lines.push('Người mua không thanh toán VNPAY trong thời gian giữ hàng, đơn tự huỷ và hàng đã trả về kho của bạn.')
  } else if (o.order_status === 'FAILED') {
    lines.push('Thanh toán VNPAY không thành công, đơn không được tạo tiếp.')
  } else if (o.order_status === 'RETURNING') {
    lines.push('Giao hàng không thành công, kiện đang được GHN hoàn về cho bạn.')
  } else if (o.order_status === 'RETURNED') {
    lines.push('Giao hàng không thành công, kiện đã hoàn về cho bạn.')
  } else {
    const who = c?.by ? ACTOR[c.by] ?? c.by : null
    lines.push(`Đơn bị huỷ${who ? ` bởi ${who}` : ''}${c?.reason ? `: “${c.reason}”` : '.'}`)
  }
  if (c) {
    if (c.refunded_to_buyer > 0) lines.push(`Đã hoàn ${money(c.refunded_to_buyer)} cho người mua, bạn không nhận khoản này.`)
    else if (c.payment_status === 'UNPAID' || c.payment_status === 'PENDING' || !c.payment_status) lines.push('Người mua chưa thanh toán nên không phát sinh tiền.')
    else lines.push('Không phát sinh doanh thu cho bạn.')
    if (c.seller_penalty_points && c.seller_penalty_points > 0) lines.push(`Bạn bị trừ ${c.seller_penalty_points} điểm uy tín.`)
  }
  return lines
}

/** Tiền của đơn trả hàng: số gốc, phí sàn được hoàn, thực nhận sau khi trừ phí gửi trả bạn chịu */
function ReturnMoney({ o }: { o: DirectRevenueOrder }) {
  const r = o.return!
  const refunded = r.status === 'REFUNDED'
  const gross = r.original_gross ?? o.gross
  const fee = r.original_fee ?? o.platform_fee
  const charge = r.return_shipping_charge ?? 0
  const sub = 'mt-0.5 block text-[11px] font-normal'
  return (
    <>
      <td className="luna-num px-4 py-3 text-right">
        <span className={refunded ? 'text-luna-muted line-through' : 'text-luna-text'}>{money(gross)}</span>
        <span className={`${sub} text-luna-body`}>{refunded ? `Hoàn người mua ${money(r.refunded_to_buyer)}` : 'Đang tạm giữ'}</span>
      </td>
      <td className="luna-num px-4 py-3 text-right text-luna-body">
        {refunded ? (
          <>
            <span className="text-luna-text">{money(fee - (r.fee_refunded ?? 0))}</span>
            {(r.fee_refunded ?? 0) > 0 && <span className={`${sub} text-luna-success`}>Không thu {money(r.fee_refunded ?? 0)}</span>}
          </>
        ) : <span>−{money(fee)}</span>}
      </td>
      <td className="luna-num px-4 py-3 text-right font-semibold">
        {refunded ? (
          <>
            <span className={charge > 0 ? 'text-luna-danger' : 'text-luna-text'}>{charge > 0 ? `−${money(charge)}` : money(o.net)}</span>
            {charge > 0 && <span className={`${sub} text-luna-body`}>Phí gửi trả · {!r.return_shipping_settled ? 'chờ trừ' : r.return_shipping_from_wallet ? 'đã trừ ví' : 'đã trừ khoản giải ngân'}</span>}
          </>
        ) : (
          <>
            <span className="text-luna-muted">{money(gross - fee)}</span>
            <span className={`${sub} text-luna-body`}>Chưa chắc nhận</span>
          </>
        )}
      </td>
    </>
  )
}

/** Doanh thu Mua trên sàn của Seller (GET /seller/revenue/direct-sale): tách khỏi doanh thu đấu giá */
export function DirectRevenue() {
  const res = useAsync(directSaleRevenue, 'seller-direct-revenue')
  const [bucket, setBucket] = useState<DirectRevenueOrder['bucket'] | ''>('')

  if (res.loading) {
    return <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
  }
  if (!res.data) {
    return (
      <EmptyBlock icon="cloud_off" title="Không tải được doanh thu Mua trên sàn" text={res.error || 'Vui lòng thử lại sau.'}>
        <button type="button" onClick={() => window.location.reload()} className={btnPrimary}>Tải lại</button>
      </EmptyBlock>
    )
  }
  const { summary: s, months, orders } = res.data
  const bars = months.map((m) => {
    const [y, mm] = m.month.split('-')
    return { key: m.month, label: `T${Number(mm)}/${y.slice(2)}`, value: m.gross, count: m.count }
  })
  const rows = orders.filter((o) => !bucket || o.bucket === bucket)

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-luna-body">Đơn Mua trên sàn của bạn: tiền hàng đã giao, phí sàn đã trừ, phần thực nhận đã vào ví hoặc đang chờ giải ngân.</p>
      <section aria-label="Số liệu doanh thu Mua trên sàn" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile label="Tiền hàng đã giao" icon="local_shipping" value={<span className="text-luna-primary">{money(s.sold_gross)}</span>} sub={`${s.sold_count} đơn · trước phí`} />
        <StatTile label="Phí sàn đã trừ" icon="percent" value={money(s.sold_fee)} sub="6% tiền hàng + 3.000đ mỗi đơn" />
        <StatTile label="Thực nhận" icon="account_balance_wallet" value={money(s.sold_net)}
          sub={<>
            <Link to="/seller/wallet" className="text-luna-success hover:underline">{money(s.paid_out)} đã vào ví</Link> · {money(s.awaiting_payout)} chờ giải ngân
            {(s.return_charges ?? 0) > 0 && (
              <span className="block text-luna-danger">
                −{money(s.return_charges ?? 0)} phí gửi trả{(s.return_charges_open ?? 0) > 0 ? ` (${money(s.return_charges_open ?? 0)} chưa trừ)` : ''}
              </span>
            )}
          </>} />
        <StatTile label="Đơn đang xử lý" icon="pending_actions" value={money(s.in_progress_gross)} sub={`${s.in_progress_count} đơn chờ xác nhận / giao`} />
      </section>

      <section className="grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 lg:col-span-8">
          <h2 className="text-lg font-semibold text-luna-text">Tiền hàng đã giao theo tháng</h2>
          <p className="mb-4 text-xs text-luna-body">Đơn Mua trên sàn đã giao thành công, 6 tháng gần nhất (trước phí).</p>
          <MonthBars data={bars} unit="đơn" emptyText="Chưa có đơn Mua trên sàn nào được giao trong 6 tháng qua." />
        </div>
        <div className="flex flex-col gap-4 rounded-luna border border-luna-primary/30 bg-luna-primary/5 p-5 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="verified_user" className="text-xl text-luna-primary" />Khi nào tiền về ví?</h2>
          <ol className="flex flex-col gap-3 text-sm text-luna-body">
            {[
              'Đơn giao thành công qua GHN.',
              'Tiền được giữ 7 ngày đổi trả, hoặc đến khi người mua bấm "Đã nhận được hàng".',
              'Bộ phận Tài chính giải ngân: tiền hàng trừ phí sàn vào Ví Luna Cyana của bạn. Đơn COD cần đối soát xong.',
            ].map((t, i) => (
              <li key={t} className="flex gap-3"><span className="luna-num grid size-6 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-[11px] font-bold text-luna-primary">{i + 1}</span>{t}</li>
            ))}
          </ol>
          {(s.return_count ?? 0) + (s.expired_count ?? 0) + s.cancelled_count > 0 && (
            <p className="text-xs text-luna-body">
              Không tính vào doanh thu: {[
                s.return_count ? `${s.return_count} đơn trả hàng` : null,
                s.expired_count ? `${s.expired_count} đơn hết hạn thanh toán` : null,
                s.cancelled_count ? `${s.cancelled_count} đơn huỷ / giao thất bại` : null,
              ].filter(Boolean).join(' · ')}.
            </p>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {BUCKETS.map((b) => (
            <button key={b.key || 'all'} type="button" aria-pressed={bucket === b.key} onClick={() => setBucket(b.key)}
              className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${bucket === b.key ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}>
              {b.label}<span className="luna-num rounded-full bg-luna-elevated px-1.5 text-[11px]">{b.key ? orders.filter((o) => o.bucket === b.key).length : orders.length}</span>
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <div className="rounded-luna border border-luna-line bg-luna-elevated/40 p-6 text-center text-sm text-luna-body">Chưa có đơn Mua trên sàn nào.</div>
        ) : (
          <div className="overflow-x-auto rounded-luna border border-luna-line bg-luna-elevated/40">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-luna-line text-[11px] uppercase tracking-wider text-luna-body">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mã đơn & sản phẩm</th>
                  <th className="px-4 py-3 font-semibold">Ngày</th>
                  <th className="px-4 py-3 text-right font-semibold">Tiền hàng</th>
                  <th className="px-4 py-3 text-right font-semibold">Phí sàn</th>
                  <th className="px-4 py-3 text-right font-semibold">Thực nhận</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const stage = o.return ? returnStage(o.return, 'SELLER') : null
                  const st = stage
                    ? { label: stage.label, tone: stage.tone }
                    : (o.bucket === 'CANCELLED' || o.bucket === 'EXPIRED') && CLOSED_STATUS[o.order_status]
                      ? { label: CLOSED_STATUS[o.order_status], tone: 'mute' as const }
                      : BUCKET_LABEL[o.bucket]
                  // Đơn trả hàng: trạng thái payout (Tạm giữ) đã nằm trong giai đoạn trả hàng, không hiện thêm
                  const pay = o.payout_status && !o.return ? PAYOUT[o.payout_status] : null
                  const counted = o.counted ?? (o.bucket === 'SOLD' || o.bucket === 'IN_PROGRESS')
                  const note = stage
                    ? [
                        stage.note,
                        ...(o.return && o.return.refunded_to_buyer > 0 ? [`Đã hoàn ${money(o.return.refunded_to_buyer)} cho người mua.`] : []),
                        ...(o.return?.fee_refunded ? [`Sàn không thu phí ${money(o.return.fee_refunded)} của đơn này.`] : []),
                        ...(o.return?.return_shipping_charge ? [`Bạn chịu phí gửi trả ${money(o.return.return_shipping_charge)}${!o.return.return_shipping_settled ? ', ví chưa đủ số dư nên sẽ trừ khi ví có tiền hoặc vào khoản giải ngân kế tiếp' : o.return.return_shipping_from_wallet ? ', đã trừ vào Ví Luna Cyana' : ', đã trừ vào khoản giải ngân'}.`] : []),
                      ]
                    : o.bucket === 'CANCELLED' || o.bucket === 'EXPIRED' ? closedNote(o) : null
                  const noteAt = o.return ? o.return.refunded_at ?? o.return.received_at ?? o.return.shipped_back_at ?? o.return.accepted_at ?? o.return.requested_at : o.closed?.at
                  return (
                    <Fragment key={o.order_id}>
                    <tr className={note ? '' : 'border-b border-luna-line/50 last:border-0'}>
                      <td className="px-4 py-3">
                        <Link to={sellerDirectOrderHref(o.order_id)} className="font-semibold text-luna-text hover:text-luna-primary">{o.product_name ?? o.order_id}{o.line_count > 1 ? ` (+${o.line_count - 1})` : ''}</Link>
                        <p className="luna-num text-xs text-luna-body">{o.order_id}{o.payment_method ? ` · ${o.payment_method === 'NEXUS_WALLET' ? 'Ví' : o.payment_method}` : ''}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-luna-body">{relativeDay(o.delivered_at ?? o.order_time, true)}</td>
                      {o.return && !counted ? <ReturnMoney o={o} /> : (
                        <>
                          <td className={`luna-num px-4 py-3 text-right ${counted ? 'text-luna-text' : 'text-luna-muted line-through'}`}>{money(o.gross)}</td>
                          <td className="luna-num px-4 py-3 text-right text-luna-body">{counted ? `−${money(o.platform_fee)}` : '—'}</td>
                          <td className="luna-num px-4 py-3 text-right font-semibold text-luna-primary">{counted ? money(o.net) : '—'}</td>
                        </>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Pill tone={st.tone}>{st.label}</Pill>
                          {pay && <Pill tone={pay.tone}>{pay.label}</Pill>}
                        </div>
                      </td>
                    </tr>
                    {note && (
                      <tr className="border-b border-luna-line/50 last:border-0">
                        <td colSpan={6} className="px-4 pb-3 pt-0">
                          <div className="flex items-start gap-2 rounded-luna-sm bg-luna-surface/60 px-3 py-2 text-xs leading-relaxed text-luna-body">
                            <Icon name="info" className="mt-0.5 text-sm text-luna-muted" />
                            <p>
                              {note.join(' ')}
                              {noteAt && <span className="text-luna-muted"> · {relativeDay(noteAt, true)}</span>}
                              {o.return && <> · <Link to="/seller/tra-hang" className="font-semibold text-luna-primary hover:underline">Xem trả hàng</Link></>}
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
