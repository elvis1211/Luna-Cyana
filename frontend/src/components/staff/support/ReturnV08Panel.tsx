import { useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '../../common/Icon'
import { supportCard } from './supportStyles'
import { useAuth } from '../../../state/authStore'
import { useNow } from '../../../hooks/useNow'
import { sameUser } from '../../../utils/sameUser'
import { staffV08Service } from '../../../services/staffV08Service'
import { supportService } from '../../../services/supportService'
import { returnService } from '../../../services/returnService'
import { getErrorMessage } from '../../../services/apiError'
import { formatViDateTime } from '../../../utils/format'
import type { ComplaintDetail, GhnClaimStatus } from '../../../types/support'

const vnd = (n: number | null | undefined) => (n == null ? '—' : `${n.toLocaleString('vi-VN')} đ`)
const GHN_LABEL: Record<GhnClaimStatus, string> = {
  FILED: 'Đã gửi hồ sơ', IN_REVIEW: 'GHN đang xét', APPROVED: 'GHN chấp nhận', REJECTED: 'GHN từ chối', PAID: 'GHN đã bồi thường',
}
const GHN_NEXT: Partial<Record<GhnClaimStatus, GhnClaimStatus[]>> = {
  FILED: ['IN_REVIEW', 'APPROVED', 'REJECTED'], IN_REVIEW: ['APPROVED', 'REJECTED'], APPROVED: ['PAID'],
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-luna-muted">{label}</span>
      <span className="text-right font-semibold text-luna-text">{children}</span>
    </div>
  )
}

/**
 * Phần Return v0.8 trên trang chi tiết khiếu nại của Support (mục 7.2-7.3): số lượng trả, nơi nhận hàng trả, phản hồi người bán,
 * hạn gửi trả 7 ngày; chốt hàng trả về người bán (REFUND / REJECT); cập nhật khiếu nại GHN (demo) — PAID cộng bồi thường về ví người bán.
 */
export function ReturnV08Panel({ d, canResolve, heldByMe = false, onClaim, claiming, onUpdated }: { d: ComplaintDetail; canResolve: boolean; heldByMe?: boolean; onClaim?: () => void; claiming?: boolean; onUpdated: (d: ComplaintDetail, message: string) => void }) {
  const { user } = useAuth()
  const now = useNow()
  const [reviewNote, setReviewNote] = useState('')
  const [claimNext, setClaimNext] = useState<GhnClaimStatus | ''>('')
  const [claimAmount, setClaimAmount] = useState('')
  const [claimNote, setClaimNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (d.return_to === undefined) return null // backend cũ / Mock API

  const toSeller = d.return_to === 'SELLER'
  const needsReview = canResolve && d.status === 'AWAITING_RETURN' && toSeller && !!d.returned_at && d.return_condition_ok === false
  const claim = d.ghn_claim ?? null
  const nextOptions = claim ? GHN_NEXT[claim.status] ?? [] : []
  const ghnTask = d.ghn_task
  const ghnHeldByMe = !!user && ghnTask?.status === 'IN_PROGRESS' && sameUser(ghnTask.assignee_id, user.user_id)
    && (!ghnTask.lease_expires_at || Date.parse(ghnTask.lease_expires_at) > now)

  const claimGhn = async () => {
    if (!canResolve || ghnTask?.status !== 'OPEN' || busy) return
    setBusy(true)
    setError('')
    try {
      await staffV08Service.claimTask(ghnTask.task_id)
      onUpdated(await supportService.getComplaint(d.complaint_id), 'Đã nhận task bồi thường GHN.')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const run = async (fn: () => Promise<ComplaintDetail>, message: string) => {
    setBusy(true)
    setError('')
    try {
      onUpdated(await fn(), message)
      setReviewNote('')
      setClaimNext('')
      setClaimAmount('')
      setClaimNote('')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="v08-title" className={`${supportCard} flex flex-col gap-4 p-5 sm:p-6`}>
      <h2 id="v08-title" className="flex items-center gap-2 text-lg font-bold text-luna-text">
        <Icon name="assignment_return" className="text-xl text-luna-primary" /> Trả hàng và bồi thường
      </h2>
      <div className="flex flex-col gap-1.5">
        {d.quantity != null && <Row label="Số lượng trả">{d.quantity}</Row>}
        <Row label="Hàng trả về">{toSeller ? `Người bán${d.seller_name ? ` (${d.seller_name})` : ''}` : 'Kho Luna Cyana (Operations nghiệm thu)'}</Row>
        {d.damage_cause && <Row label="Phân loại">{d.damage_cause === 'TRANSPORT' ? 'Hư do vận chuyển' : 'Hàng lỗi từ đầu'}</Row>}
        {d.return_shipping_payer && <Row label="Phí gửi trả">{d.return_shipping_payer === 'GHN' ? 'GHN chịu' : `Người bán chịu (${vnd(d.return_shipping_fee)})`}</Row>}
        {d.return_waybill && <Row label="Vận đơn hoàn GHN">{d.return_waybill.code} · về {d.return_waybill.destination}</Row>}
        {d.ship_back_by && <Row label="Hạn người mua gửi trả">{formatViDateTime(d.ship_back_by)}</Row>}
        {d.shipped_back_at && <Row label="Người mua đã gửi">{formatViDateTime(d.shipped_back_at)}{d.ship_back_tracking ? ` · ${d.ship_back_tracking}` : ''}</Row>}
        {d.returned_at && <Row label="Người bán xác nhận nhận">{formatViDateTime(d.returned_at)}{d.return_condition_ok === false ? ' · báo sai lệch' : ''}</Row>}
        {d.return_received_note && <Row label="Ghi chú nhận hàng">{d.return_received_note}</Row>}
        {d.refund?.fee_refund != null && d.refund.fee_refund > 0 && <Row label="Phí hoàn cho người bán">{vnd(d.refund.fee_refund)}</Row>}
      </div>

      {d.seller_response ? (
        <div className="rounded-lg border border-white/10 bg-luna-bg p-3 text-sm">
          <p className="font-semibold text-luna-text">Phản hồi của người bán · {formatViDateTime(d.seller_response.at)}</p>
          <p className="mt-1 leading-6 text-luna-body">{d.seller_response.statement}</p>
          {d.seller_response.evidence.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {d.seller_response.evidence.map((f) => <li key={f.url}><a href={f.url} target="_blank" rel="noreferrer" className="text-xs text-luna-primary underline">{f.name}</a></li>)}
            </ul>
          )}
        </div>
      ) : d.status === 'NEW' && <p className="text-xs text-luna-muted">Người bán chưa phản hồi. Có thể quyết định mà không cần chờ.</p>}

      {needsReview && (
        <div className="flex flex-col gap-2 rounded-lg border border-luna-primary/30 p-3">
          {!heldByMe && <div className="text-sm text-luna-body">Nhận task xử lý tranh chấp hàng trả trước khi quyết định.
            {d.task?.status === 'OPEN' && <button type="button" disabled={claiming} onClick={onClaim} className="nx-gold ml-2 min-h-10 px-3">Nhận task</button>}
          </div>}
          <p className="text-sm font-semibold text-luna-text">{d.return_condition_ok === false ? 'Người bán báo hàng trả về không đúng' : 'Chưa có xác nhận nhận hàng của người bán'}</p>
          <textarea aria-label="Ghi chú quyết định" rows={2} value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Căn cứ (bắt buộc)"
            className="w-full rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text focus:border-luna-primary focus:outline-none" />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy || !heldByMe || !reviewNote.trim()} onClick={() => void run(() => returnService.returnReview(d.complaint_id, 'REFUND', reviewNote.trim()), 'Đã chuyển Finance hoàn tiền.')}
              className="nx-gold inline-flex min-h-10 items-center justify-center px-3 text-sm disabled:opacity-50">Hàng đã về, hoàn tiền</button>
            <button type="button" disabled={busy || !heldByMe || !reviewNote.trim()} onClick={() => void run(() => returnService.returnReview(d.complaint_id, 'REJECT', reviewNote.trim()), 'Đã đóng yêu cầu, không hoàn tiền.')}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-luna-danger/40 px-3 text-sm font-semibold text-luna-danger disabled:opacity-50">Không hoàn</button>
          </div>
        </div>
      )}

      {claim && (
        <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-luna-bg p-3">
          <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-luna-text">Khiếu nại GHN (demo){claim.code ? ` · ${claim.code}` : ''}</span>
            <span className="font-semibold text-luna-primary-soft">{GHN_LABEL[claim.status]}</span>
          </p>
          {claim.amount != null && <Row label="Số tiền bồi thường">{vnd(claim.amount)}</Row>}
          {claim.compensated_to_seller_at && <Row label="Đã cộng vào ví người bán">{formatViDateTime(claim.compensated_to_seller_at)}</Row>}
          {canResolve && nextOptions.length > 0 && (
            <div className="flex flex-col gap-2">
              {!ghnHeldByMe && <div className="text-sm text-luna-body">
                <p>Bạn cần giữ task bồi thường GHN còn hiệu lực trước khi cập nhật.</p>
                {ghnTask?.status === 'OPEN' ? (
                  <button type="button" disabled={busy} onClick={() => void claimGhn()} className="nx-gold mt-2 min-h-10 px-3 disabled:opacity-50">Nhận task bồi thường GHN</button>
                ) : <p className="mt-1">{ghnTask ? 'Task đang do người khác giữ hoặc đã hết hạn. Kiểm tra hàng đợi task.' : 'Đang chờ tạo task bồi thường GHN.'}</p>}
              </div>}
              <select disabled={busy || !ghnHeldByMe} aria-label="Trạng thái mới" value={claimNext} onChange={(e) => setClaimNext(e.target.value as GhnClaimStatus)}
                className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text">
                <option value="">Chọn trạng thái mới…</option>
                {nextOptions.map((s) => <option key={s} value={s}>{GHN_LABEL[s]}</option>)}
              </select>
              {(claimNext === 'APPROVED' || (claimNext === 'PAID' && claim.amount == null)) && (
                <input disabled={busy || !ghnHeldByMe} inputMode="numeric" aria-label="Số tiền bồi thường" placeholder="Số tiền bồi thường (đ)" value={claimAmount}
                  onChange={(e) => setClaimAmount(e.target.value.replace(/\D/g, ''))}
                  className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
              )}
              <input disabled={busy || !ghnHeldByMe} aria-label="Ghi chú" placeholder="Ghi chú (tuỳ chọn)" value={claimNote} onChange={(e) => setClaimNote(e.target.value)}
                className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
              <button type="button" disabled={busy || !ghnHeldByMe || !claimNext}
                onClick={() => void run(() => returnService.ghnClaim(d.complaint_id, claimNext as GhnClaimStatus, claimAmount ? Number(claimAmount) : null, claimNote.trim()),
                  claimNext === 'PAID' ? 'Đã ghi GHN bồi thường, tiền cộng vào ví người bán.' : 'Đã cập nhật khiếu nại GHN.')}
                className="nx-gold inline-flex min-h-10 items-center justify-center px-3 text-sm disabled:opacity-50">Cập nhật</button>
              <p className="text-xs text-luna-muted">Trong lúc chờ GHN, người bán tạm chịu phần hoàn cho người mua; tiền bồi thường thuộc về người bán.</p>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
    </section>
  )
}
