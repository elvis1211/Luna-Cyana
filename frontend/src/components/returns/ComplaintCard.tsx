import { useState } from 'react'
import type { ReactNode } from 'react'
import { Pill } from '../buyer/BuyerUi'
import type { PillTone } from '../buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../buyer/buyerStyles'
import { FallbackImg } from '../guest/LunaCards'
import { money } from '../guest/lunaFormat'
import { Icon } from '../common/Icon'
import { returnService } from '../../services/returnService'
import type { PartyComplaint } from '../../services/api/returnApi'
import { getErrorMessage } from '../../services/apiError'
import { useNow } from '../../hooks/useNow'

const at = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '—')

const COMPLAINT_STATUS: Record<string, { label: string; tone: PillTone }> = {
  NEW: { label: 'Chờ Support xem xét', tone: 'warn' },
  AWAITING_RETURN: { label: 'Đã chấp nhận, chờ hàng trả về', tone: 'cyan' },
  REJECTED: { label: 'Bị từ chối', tone: 'alert' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'ok' },
  CLOSED: { label: 'Tự đóng (quá hạn gửi trả)', tone: 'mute' },
}

const GHN_STATUS: Record<string, string> = {
  FILED: 'Đã gửi hồ sơ', IN_REVIEW: 'GHN đang xét', APPROVED: 'GHN chấp nhận', REJECTED: 'GHN từ chối', PAID: 'GHN đã bồi thường',
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-xs">
      <span className="text-luna-body">{label}</span>
      <span className="text-right font-semibold text-luna-text">{children}</span>
    </div>
  )
}

/**
 * Một yêu cầu trả hàng (v0.8 mục 7.2-7.3), cho Buyer hoặc Seller.
 * Buyer: báo đã gửi hàng trả trong hạn. Seller: phản hồi trước khi Support quyết định, xác nhận đã nhận hàng trả (hàng Mua trên sàn).
 */
export function ComplaintCard({ c, role, onChanged }: { c: PartyComplaint; role: 'BUYER' | 'SELLER'; onChanged: (next: PartyComplaint) => void }) {
  const [open, setOpen] = useState<'SHIP' | 'RESPOND' | 'RECEIVED' | null>(null)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [conditionOk, setConditionOk] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const st = COMPLAINT_STATUS[c.status] ?? { label: c.status, tone: 'mute' as PillTone }
  const awaiting = c.status === 'AWAITING_RETURN'
  const toSeller = c.return_to === 'SELLER'
  const now = useNow(60_000)
  const shipOverdue = !!c.ship_back_by && Date.parse(c.ship_back_by) < now

  const run = async (fn: () => Promise<PartyComplaint>) => {
    setBusy(true)
    setError('')
    try {
      onChanged(await fn())
      setOpen(null)
      setText('')
      setFiles([])
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-4">
        <span className="size-16 shrink-0 overflow-hidden rounded-luna-sm bg-luna-card"><FallbackImg src={c.image_url} categoryName="" alt="" /></span>
        <div className="min-w-0 flex-1">
          <p className="luna-num text-xs text-luna-body">{c.complaint_id} · đơn {c.order_id} · gửi {at(c.created_at)}</p>
          <h3 className="mt-0.5 line-clamp-1 font-semibold text-luna-text">{c.product_name}</h3>
          <p className="mt-0.5 text-xs text-luna-body">{c.defect_label}{c.quantity && c.quantity > 1 ? ` · trả ${c.quantity} sản phẩm` : ''}</p>
        </div>
        <Pill tone={st.tone}>{st.label}</Pill>
      </div>

      <p className="rounded-luna-sm bg-luna-surface/60 p-3 text-sm leading-relaxed text-luna-body">{c.statement}</p>

      <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-x-6">
        {c.decision && <Row label={c.decision.verdict === 'REJECTED' ? 'Lý do từ chối' : 'Ghi chú Support'}>{c.decision.note}</Row>}
        {c.return_to && <Row label="Hàng trả về">{toSeller ? 'Người bán' : 'Kho Luna Cyana'}</Row>}
        {c.damage_cause && <Row label="Phân loại">{c.damage_cause === 'TRANSPORT' ? 'Hư do vận chuyển (GHN chịu)' : 'Hàng lỗi từ đầu'}</Row>}
        {c.return_shipping_payer && <Row label="Phí gửi trả">{c.return_shipping_payer === 'GHN' ? 'GHN chịu' : `Người bán chịu${c.return_shipping_fee ? ` (${money(c.return_shipping_fee)})` : ''}`}</Row>}
        {awaiting && c.ship_back_by && <Row label="Hạn gửi trả">{at(c.ship_back_by)}</Row>}
        {role === 'SELLER' && c.return_waybill && <Row label="Vận đơn hoàn GHN">{c.return_waybill.code}</Row>}
        {c.shipped_back_at && <Row label="Đã gửi trả">{at(c.shipped_back_at)}{c.ship_back_tracking ? ` · ${c.ship_back_tracking}` : ''}</Row>}
        {c.returned_at && <Row label="Người bán đã nhận">{at(c.returned_at)}{c.return_condition_ok === false ? ' · báo sai lệch' : ''}</Row>}
        {c.refund && <Row label={c.status === 'REFUNDED' ? 'Số tiền đã hoàn' : 'Số tiền hoàn dự kiến'}>{money(c.refund.total)}</Row>}
        {c.refund?.posted && c.refund.recorded_at && <Row label="Thời điểm ghi nhận hoàn tiền">{at(c.refund.recorded_at)}</Row>}
        {c.ghn_claim && <Row label="Khiếu nại GHN">{GHN_STATUS[c.ghn_claim.status] ?? c.ghn_claim.status}{c.ghn_claim.amount ? ` · ${money(c.ghn_claim.amount)}` : ''}</Row>}
      </div>

      {c.seller_response && (
        <div className="rounded-luna-sm border border-luna-line p-3 text-xs">
          <p className="font-semibold text-luna-text">Phản hồi của người bán · {at(c.seller_response.at)}</p>
          <p className="mt-1 text-luna-body">{c.seller_response.statement}</p>
        </div>
      )}

      {role === 'BUYER' && awaiting && !c.shipped_back_at && !shipOverdue && c.return_waybill && (
        <div className="flex flex-col gap-3 rounded-luna-sm border border-luna-primary/40 bg-luna-primary/5 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-luna-text"><Icon name="local_shipping" className="text-lg text-luna-primary" />Gửi trả hàng qua GHN</p>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-luna-sm bg-luna-surface/70 px-3 py-2">
            <span className="text-xs text-luna-body">Mã vận đơn hoàn · gửi về {c.return_waybill.destination}</span>
            <span className="luna-num font-mono text-base font-bold tracking-wider text-luna-primary">{c.return_waybill.code}</span>
          </div>
          <ol className="flex flex-col gap-1.5 text-xs leading-relaxed text-luna-body">
            <li>1. Đóng gói kỹ sản phẩm{c.quantity && c.quantity > 1 ? ` (${c.quantity} sản phẩm)` : ''} kèm đầy đủ phụ kiện, ghi mã vận đơn hoàn lên kiện.</li>
            <li>2. Giao kiện cho bưu tá GHN hoặc mang ra bưu cục GHN gần nhất và đọc mã vận đơn. Bạn không cần ghi địa chỉ người nhận.</li>
            <li>3. Bấm "Tôi đã giao hàng cho GHN" bên dưới trước hạn {at(c.ship_back_by)}.</li>
          </ol>
          <p className="text-xs text-luna-body">
            Phí gửi trả: {c.return_shipping_payer === 'GHN' ? 'GHN chịu (hư hỏng do vận chuyển)' : 'người bán chịu'}, bạn không phải trả.
          </p>
          <button type="button" disabled={busy} onClick={() => void run(() => returnService.shipBack(c.complaint_id, ''))} className={btnPrimary}>
            <Icon name="task_alt" className="text-base" />{busy ? 'Đang ghi nhận…' : 'Tôi đã giao hàng cho GHN'}
          </button>
        </div>
      )}
      {/* Yêu cầu được chấp thuận trước khi có vận đơn hoàn tự động: nhập mã vận đơn tự gửi như trước */}
      {role === 'BUYER' && awaiting && !c.shipped_back_at && !shipOverdue && !c.return_waybill && (open === 'SHIP' ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => returnService.shipBack(c.complaint_id, text.trim())) }}>
          <label htmlFor={`ship-${c.complaint_id}`} className="text-xs font-semibold text-luna-text">Mã vận đơn gửi trả (nếu có)</label>
          <input id={`ship-${c.complaint_id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={60} className="rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-sm text-luna-input-ink outline-none focus:border-luna-primary" />
          <div className="flex gap-2">
            <button type="button" onClick={() => setOpen(null)} className={`${btnGhost} flex-1`}>Đóng</button>
            <button type="submit" disabled={busy} className={`${btnPrimary} flex-1`}>Xác nhận đã gửi</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setOpen('SHIP')} className={btnPrimary}><Icon name="local_shipping" className="text-base" />Tôi đã gửi hàng trả</button>
      ))}
      {role === 'BUYER' && awaiting && !c.shipped_back_at && shipOverdue && (
        <p className="text-xs text-luna-danger">Đã quá hạn gửi trả, yêu cầu sẽ tự đóng.</p>
      )}

      {role === 'SELLER' && c.status === 'NEW' && (open === 'RESPOND' ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(() => returnService.sellerRespond(c.complaint_id, text.trim(), files)) }}>
          <label htmlFor={`resp-${c.complaint_id}`} className="text-xs font-semibold text-luna-text">Phản hồi cho Support (ví dụ tình trạng lúc đóng gói)</label>
          <textarea id={`resp-${c.complaint_id}`} rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} className="rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-sm text-luna-input-ink outline-none focus:border-luna-primary" />
          <label className="text-xs text-luna-body">Ảnh đóng gói / bằng chứng (tuỳ chọn)
            <input type="file" multiple accept="image/*,video/*" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="mt-1 block w-full text-xs text-luna-body" />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setOpen(null)} className={`${btnGhost} flex-1`}>Đóng</button>
            <button type="submit" disabled={busy || !text.trim()} className={`${btnPrimary} flex-1`}>Gửi phản hồi</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => { setText(c.seller_response?.statement ?? ''); setOpen('RESPOND') }} className={btnGhost}>
          <Icon name="chat" className="text-base" />{c.seller_response ? 'Sửa phản hồi' : 'Phản hồi trước khi Support quyết định'}
        </button>
      ))}

      {role === 'SELLER' && awaiting && toSeller && (!c.returned_at || c.return_condition_ok === false) && (open === 'RECEIVED' ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => returnService.sellerReceived(c.complaint_id, conditionOk, text.trim())) }}>
          <fieldset className="flex flex-col gap-1.5 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={conditionOk} onChange={() => setConditionOk(true)} className="accent-luna-primary" />Hàng trả về đúng và đủ</label>
            <label className="flex items-center gap-2"><input type="radio" checked={!conditionOk} onChange={() => setConditionOk(false)} className="accent-luna-primary" />Hàng trả về không đúng (Support xem lại)</label>
          </fieldset>
          <textarea aria-label="Ghi chú" placeholder={conditionOk ? 'Ghi chú (tuỳ chọn)' : 'Mô tả sai lệch (bắt buộc)'} rows={2} value={text} onChange={(e) => setText(e.target.value)}
            className="rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-sm text-luna-input-ink outline-none focus:border-luna-primary" />
          <p className="text-xs text-luna-body">Trả hàng không tự cộng lại kho; tự cập nhật số lượng nếu muốn bán tiếp.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setOpen(null)} className={`${btnGhost} flex-1`}>Đóng</button>
            <button type="submit" disabled={busy || (!conditionOk && !text.trim())} className={`${btnPrimary} flex-1`}>Xác nhận</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => { setText(''); setOpen('RECEIVED') }} className={btnPrimary}><Icon name="inventory" className="text-base" />Đã nhận hàng trả</button>
      ))}

      {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-2.5 text-xs text-luna-danger">{error}</p>}
    </article>
  )
}
