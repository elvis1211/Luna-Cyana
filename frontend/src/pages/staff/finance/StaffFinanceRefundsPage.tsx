import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../../../components/common/Icon'
import { FinanceFooter, Money } from '../../../components/staff/finance/FinancePanels'
import { financeCard, financePill } from '../../../components/staff/finance/financeStyles'
import { getErrorMessage } from '../../../services/apiError'
import { financeService } from '../../../services/financeService'
import { useAuth } from '../../../state/authStore'
import type { RefundClaim, RefundRecord } from '../../../types/finance'
import { formatCount, formatDong } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'
import { staffV08Service } from '../../../services/staffV08Service'
import { sameUser } from '../../../utils/sameUser'
import { useNow } from '../../../hooks/useNow'

const MAX_NOTE = 500

const fieldBox = 'w-full rounded-lg border border-white/5 bg-luna-bg px-4 text-base text-luna-text'

/** Màn Ghi hoàn tiền: chọn khiếu nại trả hàng đã chấp nhận và ghi nhận số tiền hoàn cho người mua. */
export function StaffFinanceRefundsPage() {
  const { user } = useAuth()
  const now = useNow()
  // Ghi nhận hoàn tiền: backend kiểm tra REFUND.CREATE (POST /staff/refunds)
  const canRecord = hasPermission(user, 'REFUND.CREATE')

  const [claims, setClaims] = useState<RefundClaim[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  /** Bản ghi vừa tạo — hiện thẻ "Đã ghi nhận" thay cho form */
  const [record, setRecord] = useState<RefundRecord | null>(null)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    financeService
      .listRefundClaims()
      .then((next) => {
        if (!active) return
        setClaims(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  const select = useCallback((claim: RefundClaim) => {
    setSelectedId(claim.claim_id)
    setNote(claim.resolution_note)
    setSubmitError(null)
    setRecord(null)
  }, [])

  // Tự chọn hồ sơ đầu tiên khi tải xong (hoặc khi hồ sơ đang chọn không còn)
  const selected = claims?.find((c) => c.claim_id === selectedId) ?? null
  if (claims && claims.length > 0 && !selected && !record) select(claims.find((c) => c.claim_id === new URLSearchParams(window.location.search).get('claim')) ?? claims[0])

  const amount = selected?.proposed_amount ?? 0
  const task = selected?.task
  const heldByMe = task?.status === 'IN_PROGRESS' && !!user && sameUser(task.assignee_id, user.user_id)
    && (!task.lease_expires_at || new Date(task.lease_expires_at).getTime() > now)
  const amountError = selected && amount <= 0 ? 'Không có khoản tiền hợp lệ để hoàn.' : null
  const invalid = !selected || amount <= 0 || !heldByMe || !canRecord

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!selected || invalid || busy) return
    setBusy(true)
    setSubmitError(null)
    try {
      const result = await financeService.recordRefund({ claim_id: selected.claim_id, amount, note: note.trim() })
      setRecord(result)
      setClaims((prev) => prev?.filter((c) => c.claim_id !== selected.claim_id) ?? prev)
      setSelectedId(null)
      backToMyTasks(`Đã ghi nhận hoàn tiền cho yêu cầu ${selected.claim_id}.`)
    } catch (cause) {
      setSubmitError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Ghi hoàn tiền</h1>
        <p className="mt-1 text-base text-luna-body">Ghi nhận khoản hoàn tiền cho khiếu nại trả hàng đã được chấp nhận.</p>
      </header>

      <p className="flex items-start gap-3 rounded-xl border border-luna-primary/10 bg-luna-card/70 px-5 py-3.5 text-sm text-luna-text">
        <Icon name="info" className="mt-px text-lg text-luna-primary" />
        Khoản hoàn được cộng vào ví Luna Cyana của người mua. Hệ thống không chuyển tiền về ngân hàng.
      </p>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được danh sách khiếu nại. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="claims-title" className={`${financeCard} p-6`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="claims-title" className="bm-ui-title text-2xl text-luna-text sm:text-[1.75rem]">
              Khiếu nại chờ ghi hoàn tiền
            </h2>
            {claims && <span className="shrink-0 font-mono text-xs uppercase tracking-[0.12em] text-luna-muted">{claims.length} hồ sơ</span>}
          </div>

          {!claims ? (
            <div className="mt-6 flex flex-col gap-3">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-white/[0.03]" />
              ))}
            </div>
          ) : claims.length === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-white/5 bg-luna-card/50 px-6 py-10 text-center">
              <Icon name="inbox" className="text-4xl! text-luna-muted" />
              <p className="text-base text-luna-text">Chưa có khiếu nại nào chờ ghi hoàn tiền</p>
            </div>
          ) : (
            <>
              <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 pb-2 text-sm text-luna-muted">
                <span>Người mua</span>
                <span className="text-right">Số tiền hoàn đề xuất</span>
              </div>
              <ul role="listbox" aria-label="Khiếu nại chờ ghi hoàn tiền" className="flex flex-col gap-1">
                {claims.map((c) => {
                  const active = c.claim_id === selected?.claim_id
                  return (
                    <li key={c.claim_id} role="option" aria-selected={active}>
                      <button
                        type="button"
                        onClick={() => select(c)}
                        className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border px-4 py-3 text-left transition ${
                          active ? 'border-luna-primary/60 bg-luna-card' : 'border-transparent hover:bg-white/[0.03]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-base font-medium text-luna-text">{c.buyer_name}</span>
                          <span className="block truncate text-sm text-luna-muted">{c.product_name}{c.quantity && c.quantity > 1 ? ` · trả ${c.quantity}` : ''}{c.return_to === 'SELLER' ? ' · hàng về người bán' : ''}</span>
                        </span>
                        <Money value={c.proposed_amount} className="text-base font-bold text-luna-text" unitClassName="text-xs text-luna-muted" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="record-title" className={`${financeCard} p-6`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="record-title" className="bm-ui-title text-2xl text-luna-text sm:text-[1.75rem]">
              Ghi nhận hoàn tiền
            </h2>
            {selected && <span className="max-w-48 shrink-0 truncate rounded-md bg-luna-bg px-2.5 py-1 text-sm text-luna-body">{selected.buyer_name}</span>}
          </div>

          {record ? (
            <div className="mt-6 flex flex-col gap-5">
              <div role="status" className="rounded-xl border border-luna-primary/20 bg-luna-card/70 px-5 py-4 shadow-[0_0_24px_rgb(116_220_229/0.08)]">
                <p className="flex items-center gap-2.5 text-base font-semibold text-luna-primary">
                  <Icon name="check_circle" className="text-xl" />
                  Đã ghi nhận hoàn tiền {formatDong(record.amount)}.
                </p>
                <p className="mt-2 flex items-center justify-between gap-3 pl-8 text-sm">
                  <span className="text-luna-body">Người mua: {record.buyer_name}</span>
                  <span className={`${financePill} border-luna-primary/40 bg-luna-primary/10 text-luna-primary`}>Đã hoàn tiền</span>
                </p>
                {record.fee_refund != null && record.fee_refund > 0 && (
                  <p className="mt-1 pl-8 text-sm text-luna-body">Phí nền tảng hoàn cho người bán: {formatDong(record.fee_refund)}. Khoản giải ngân của đơn đã được tính lại.</p>
                )}
              </div>
              {claims && claims.length > 0 ? (
                <button type="button" onClick={() => select(claims[0])} className="nx-gold inline-flex min-h-11 items-center justify-center gap-2 text-base!">
                  Ghi nhận khiếu nại tiếp theo <Icon name="arrow_forward" className="text-xl!" />
                </button>
              ) : (
                <p className="text-center text-sm text-luna-muted">Đã xử lý hết khiếu nại chờ ghi hoàn tiền.</p>
              )}
            </div>
          ) : !selected ? (
            <p className="mt-6 rounded-xl border border-white/5 bg-luna-card/50 px-6 py-10 text-center text-base text-luna-muted">
              {claims ? 'Không có khiếu nại nào để ghi nhận.' : 'Đang tải…'}
            </p>
          ) : (
            <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-5">
              {!heldByMe && (
                <div className="rounded-lg border border-luna-line p-4 text-sm text-luna-body">
                  <p>Bạn phải nhận task hoàn tiền trước khi xác nhận.</p>
                  {canRecord && task?.status === 'OPEN' ? (
                    <button type="button" disabled={busy} className="nx-gold mt-3 min-h-10 px-4 disabled:opacity-50"
                      onClick={async () => {
                        setBusy(true); setSubmitError(null)
                        try { await staffV08Service.claimTask(task.task_id); reload() }
                        catch (e) { setSubmitError(getErrorMessage(e)) }
                        finally { setBusy(false) }
                      }}>Nhận task hoàn tiền</button>
                  ) : <p className="mt-2">{task ? 'Task đang do nhân viên khác giữ hoặc đã hết hạn. Hãy kiểm tra hàng đợi task.' : 'Đang chờ tạo task hoàn tiền.'}</p>}
                </div>
              )}
              <div>
                <p className="text-sm text-luna-body">Sản phẩm</p>
                <p className={`${fieldBox} mt-2 flex min-h-12 items-center text-luna-body`}>{selected.product_name}</p>
              </div>
              <div>
                <p className="text-sm text-luna-body">Phương thức thanh toán gốc</p>
                <p className={`${fieldBox} mt-2 flex min-h-12 items-center`}>{selected.payment_method_label}</p>
              </div>
              <div>
                <p className="text-sm text-luna-body">Giá trị đơn hàng gốc</p>
                <p className={`${fieldBox} mt-2 flex min-h-12 items-center justify-between`}>
                  <span className="text-sm text-luna-muted">Tham chiếu</span>
                  <Money value={selected.order_value} className="font-bold text-luna-text" unitClassName="text-xs text-luna-muted" />
                </p>
              </div>
              <div>
                <label htmlFor="refund-amount" className="text-sm text-luna-body">
                  Số tiền hoàn
                </label>
                <div className="relative mt-2">
                  <input
                    id="refund-amount"
                    inputMode="numeric"
                    autoComplete="off"
                    value={formatCount(amount)}
                    readOnly
                    disabled={!canRecord || !heldByMe}
                    aria-invalid={amountError ? true : undefined}
                    aria-describedby="refund-amount-hint"
                    className={`h-12 w-full rounded-lg border bg-luna-card pl-4 pr-10 text-base font-bold tabular-nums text-luna-text focus:outline-none disabled:opacity-60 ${
                      amountError ? 'border-luna-danger focus:border-luna-danger' : 'border-transparent focus:border-luna-primary/60'
                    }`}
                  />
                  <span aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-luna-muted">
                    đ
                  </span>
                </div>
                <p id="refund-amount-hint" className={`mt-2 text-xs ${amountError ? 'text-luna-danger' : 'font-mono text-luna-muted'}`}>
                  {amountError ?? `Số tiền được duyệt: ${formatDong(selected.proposed_amount)} — cộng vào ví người mua.`}
                </p>
              </div>
              <div>
                <label htmlFor="refund-note" className="text-sm text-luna-body">
                  Ghi chú
                </label>
                <textarea
                  id="refund-note"
                  rows={3}
                  maxLength={MAX_NOTE}
                  value={note}
                  disabled={!canRecord}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-2 w-full resize-y rounded-lg border border-transparent bg-luna-card px-4 py-3 text-base leading-6 text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none disabled:opacity-60"
                />
              </div>
              {submitError && (
                <p role="alert" className="flex items-start gap-1.5 text-sm text-luna-danger">
                  <Icon name="error" className="mt-0.5 text-base" />
                  {submitError}
                </p>
              )}
              {canRecord ? (
                <button
                  type="submit"
                  disabled={invalid || busy}
                  className="nx-gold min-h-12 w-full text-base! disabled:cursor-not-allowed disabled:bg-luna-card! disabled:text-luna-muted! disabled:shadow-none!"
                >
                  {busy ? 'Đang ghi nhận…' : 'Ghi nhận hoàn tiền'}
                </button>
              ) : (
                <p className="text-sm text-luna-muted">Bạn chỉ có quyền xem khiếu nại hoàn tiền.</p>
              )}
            </form>
          )}
        </section>
      </div>

      <FinanceFooter />
    </div>
  )
}
