import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../components/common/Icon'
import { FinanceFooter, Money } from '../components/finance/FinancePanels'
import { financeCard, financePill, financeTag } from '../components/finance/financeStyles'
import { RejectReviewDialog } from '../components/staff/RejectReviewDialog'
import { useNow } from '../hooks/useNow'
import { getErrorMessage } from '../services/apiError'
import { financeService } from '../services/financeService'
import { useAuth } from '../state/authStore'
import type { GatewayCase, GatewayCaseStatus, GatewayVerdict } from '../types/finance'
import { formatVnDateTime } from '../utils/finance'
import { pad2 } from '../utils/format'
import { hasPermission } from '../utils/permissions'

/** Còn dưới mức này thì đồng hồ chuyển đỏ */
const URGENT_MS = 2 * 3_600_000

const STATUS: Record<GatewayCaseStatus, { label: string; className: string }> = {
  PENDING: { label: 'Chờ xác minh', className: 'border-white/10 bg-[#0a2537] text-stone-100' },
  GATEWAY_ERROR: { label: 'Lỗi cổng', className: 'border-amber-300/40 bg-amber-300/10 text-amber-300' },
  NOT_GATEWAY_ERROR: { label: 'Không phải lỗi cổng', className: 'border-white/5 bg-transparent text-stone-400' },
}

const VERDICT_DIALOG: Record<GatewayVerdict, { title: string; description: string; label: string; placeholder: string; submit: string }> = {
  GATEWAY_ERROR: {
    title: 'Đánh dấu lỗi cổng thanh toán',
    description: 'Người thắng không bị xử lý vi phạm và được gia hạn thanh toán thêm 24 giờ. Tiền cọc tiếp tục được giữ.',
    label: 'Căn cứ xác minh',
    placeholder: 'Ví dụ: VNPAY xác nhận sự cố kết nối ngân hàng phát hành 16:30–16:45…',
    submit: 'Xác nhận lỗi cổng',
  },
  NOT_GATEWAY_ERROR: {
    title: 'Không phải lỗi cổng',
    description: 'Giữ nguyên hạn thanh toán. Nếu quá hạn mà chưa thanh toán đủ, đơn bị hủy, tiền cọc bị tịch thu và lô chuyển cho người kế tiếp.',
    label: 'Căn cứ xác minh',
    placeholder: 'Ví dụ: Cổng hoạt động bình thường, giao dịch thất bại do thẻ của người mua không đủ số dư…',
    submit: 'Xác nhận',
  },
}

function countdown(deadline: string, now: number) {
  const left = Math.max(0, Date.parse(deadline) - now)
  const s = Math.floor(left / 1000)
  return { left, text: `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}` }
}

function Countdown({ deadline, now, suffix = '' }: { deadline: string; now: number; suffix?: string }) {
  const { left, text } = countdown(deadline, now)
  const tone = left === 0 ? 'bg-[#0a2537] text-stone-400' : left < URGENT_MS ? 'bg-red-900 text-red-300' : 'bg-[#0a2537] text-amber-300'
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 font-mono text-sm tabular-nums ${tone}`}>
      {left === 0 ? 'Đã quá hạn' : `${text}${suffix}`}
    </span>
  )
}

/** Màn Xác minh lỗi cổng thanh toán: người thắng chưa thanh toán trong 24 giờ, xác định có phải do cổng thanh toán hay không. */
export function StaffFinanceIncidentsPage() {
  const { user } = useAuth()
  const canVerify = hasPermission(user, 'PAYOUT.APPROVE')
  const now = useNow()
  const [cases, setCases] = useState<GatewayCase[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<GatewayVerdict | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    financeService
      .listGatewayCases()
      .then((next) => {
        if (!active) return
        setCases(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(id)
  }, [notice])

  const selected = cases?.find((c) => c.case_id === selectedId) ?? cases?.find((c) => c.status === 'PENDING') ?? cases?.[0] ?? null
  const pendingCount = cases?.filter((c) => c.status === 'PENDING').length ?? 0

  const closeDialog = useCallback(() => {
    setVerdict(null)
    setActionError(null)
  }, [])

  async function submit(note: string) {
    if (!selected || !verdict) return
    setBusy(true)
    setActionError(null)
    try {
      const next = await financeService.verifyGatewayCase(selected.case_id, { verdict, note })
      setCases((prev) => prev?.map((c) => (c.case_id === next.case_id ? next : c)) ?? prev)
      setSelectedId(next.case_id)
      setVerdict(null)
      setNotice(verdict === 'GATEWAY_ERROR' ? 'Đã đánh dấu lỗi cổng — người thắng được gia hạn thanh toán 24 giờ.' : 'Đã xác minh: không phải lỗi cổng.')
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const expired = selected ? Date.parse(selected.deadline_at) <= now : false

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-stone-50 sm:text-[2.5rem]">Xác minh lỗi cổng thanh toán</h1>
        <p className="mt-1 text-base text-stone-300">Phiên có người thắng chưa thanh toán trong 24 giờ.</p>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
          <span>Không tải được danh sách phiên. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-red-200 underline underline-offset-4 hover:text-stone-50">
            Thử lại
          </button>
        </div>
      )}

      {cases && cases.length === 0 ? (
        <section className={`${financeCard} flex flex-col items-center gap-3 px-6 py-16 text-center`}>
          <Icon name="verified" className="text-4xl! text-amber-300" />
          <h2 className="text-xl font-bold text-stone-50">Không có phiên nào cần xác minh</h2>
          <p className="text-sm text-stone-400">Các phiên có giao dịch lỗi cổng thanh toán sẽ xuất hiện ở đây.</p>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
          <section aria-labelledby="cases-title" className={`${financeCard} p-6`}>
            <div className="flex items-center justify-between gap-3">
              <h2 id="cases-title" className="flex items-center gap-3 text-xl font-bold text-stone-50">
                Phiên cần xác minh
                {cases && <span className="rounded-full bg-[#0a2537] px-2.5 py-0.5 font-mono text-xs text-amber-300">{pendingCount}</span>}
              </h2>
              {cases && <span className="font-mono text-xs text-stone-400">{cases.length} phiên gần nhất</span>}
            </div>

            {!cases ? (
              <div className="mt-6 flex flex-col gap-3">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
                ))}
              </div>
            ) : (
              <ul className="mt-5 flex flex-col gap-2">
                {cases.map((c) => {
                  const active = c.case_id === selected?.case_id
                  return (
                    <li key={c.case_id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(c.case_id)}
                        aria-current={active ? 'true' : undefined}
                        className={`relative flex w-full flex-col gap-2.5 rounded-lg border px-4 py-3.5 text-left transition ${
                          active
                            ? 'border-amber-300/40 bg-[#0a2537] before:absolute before:inset-y-3 before:left-0 before:w-0.5 before:rounded-full before:bg-amber-300'
                            : 'border-white/5 hover:bg-white/[0.02]'
                        }`}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="min-w-0 truncate text-base font-medium text-stone-50">{c.product_name}</span>
                          <span className={`${financePill} whitespace-nowrap ${STATUS[c.status].className}`}>{STATUS[c.status].label}</span>
                        </span>
                        <span className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-stone-400">
                            Giá chốt <Money value={c.hammer_price} className="font-semibold text-stone-100" unitClassName="text-xs text-stone-400" />
                          </span>
                          <Countdown deadline={c.deadline_at} now={now} />
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="case-title" className={`${financeCard} p-6`}>
            {!selected ? (
              <div className="h-96 animate-pulse rounded-lg bg-white/[0.03]" />
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 id="case-title" className="text-xl font-bold text-stone-50">
                      Chi tiết xác minh phiên
                    </h2>
                    <p className="mt-1 text-base text-stone-300">
                      Sản phẩm: <b className="font-semibold text-stone-50">{selected.product_name}</b>
                    </p>
                  </div>
                  <Countdown deadline={selected.deadline_at} now={now} suffix=" còn lại" />
                </div>

                <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-[#03111c]/70 px-4 py-3">
                    <dt className="font-mono text-xs uppercase tracking-[0.08em] text-stone-400">Người thắng</dt>
                    <dd className="mt-1.5 flex items-center gap-1.5 font-semibold text-stone-50">
                      <Icon name="lock" className="text-base text-amber-300" /> {selected.winner_alias}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[#03111c]/70 px-4 py-3">
                    <dt className="font-mono text-xs uppercase tracking-[0.08em] text-stone-400">Giá chốt</dt>
                    <dd className="mt-1 text-xl font-bold text-stone-50">
                      <Money value={selected.hammer_price} unitClassName="text-xs text-stone-400" />
                    </dd>
                  </div>
                  <div className="rounded-lg bg-[#03111c]/70 px-4 py-3">
                    <dt className="font-mono text-xs uppercase tracking-[0.08em] text-stone-400">Tiền cọc đã nộp</dt>
                    <dd className="mt-1 text-xl font-bold text-amber-300">
                      <Money value={selected.deposit} unitClassName="text-xs" />
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex items-baseline justify-between gap-3">
                  <h3 className="text-lg font-bold text-stone-50">Các lần thanh toán thất bại</h3>
                  <span className="font-mono text-xs text-stone-400">{selected.attempts.length} lượt ghi nhận từ cổng</span>
                </div>
                <ol className="mt-3 flex flex-col gap-3">
                  {selected.attempts.map((a) => (
                    <li key={a.attempt_no} className="rounded-lg border border-white/5 bg-[#03111c]/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-sm">
                          <span aria-hidden className="size-2 rounded-full bg-red-400" />
                          <b className="text-stone-50">Lần {a.attempt_no}</b>
                          <span className="font-mono text-stone-300">{formatVnDateTime(a.at)}</span>
                        </p>
                        <span className={`${financeTag} border-amber-300/20 bg-amber-300/10 text-amber-300`}>Cổng {a.gateway}</span>
                      </div>
                      <p className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#0a2537]/60 px-3 py-2">
                        <code className="font-mono text-sm text-red-300">{a.error_code}</code>
                        <Money value={a.amount} className="text-base text-stone-50" unitClassName="ml-0! text-xs text-stone-400" />
                      </p>
                      <p className="mt-2 text-sm text-stone-300">Lý do: {a.reason}</p>
                    </li>
                  ))}
                </ol>

                {selected.status !== 'PENDING' ? (
                  <div
                    role="status"
                    className={`mt-6 rounded-xl border px-5 py-4 ${
                      selected.status === 'GATEWAY_ERROR' ? 'border-amber-300/30 bg-amber-300/5' : 'border-white/10 bg-[#0a2537]/50'
                    }`}
                  >
                    <p className={`flex items-center gap-2 font-semibold ${selected.status === 'GATEWAY_ERROR' ? 'text-amber-300' : 'text-stone-100'}`}>
                      <Icon name={selected.status === 'GATEWAY_ERROR' ? 'check_circle' : 'cancel'} className="text-xl" />
                      {selected.status === 'GATEWAY_ERROR' ? 'Đã xác minh: lỗi cổng thanh toán' : 'Đã xác minh: không phải lỗi cổng'}
                    </p>
                    <p className="mt-1.5 pl-7 text-sm text-stone-300">
                      {selected.status === 'GATEWAY_ERROR'
                        ? `Hạn thanh toán mới: ${formatVnDateTime(selected.deadline_at)}.`
                        : 'Quá hạn mà chưa thanh toán đủ: hủy đơn, tịch thu cọc, chuyển lô cho người kế tiếp.'}
                    </p>
                    {selected.decided_by && selected.decided_at && (
                      <p className="mt-1 pl-7 text-xs text-stone-400">
                        {selected.decided_by} · {formatVnDateTime(selected.decided_at)}
                        {selected.decision_note && ` — ${selected.decision_note}`}
                      </p>
                    )}
                  </div>
                ) : expired ? (
                  <p className="mt-6 rounded-lg border border-white/10 px-4 py-3 text-sm text-stone-400">Đã quá hạn thanh toán, không thể xác minh phiên này.</p>
                ) : canVerify ? (
                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button type="button" onClick={() => setVerdict('GATEWAY_ERROR')} className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap px-3 text-[0.9375rem]!">
                      <Icon name="check_circle" className="text-xl!" /> Đánh dấu lỗi cổng thanh toán
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerdict('NOT_GATEWAY_ERROR')}
                      className="inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-red-900 px-3 text-[0.9375rem] font-semibold text-red-300 transition hover:bg-red-800 hover:text-red-200"
                    >
                      <Icon name="cancel" className="text-xl" /> Không phải lỗi cổng
                    </button>
                  </div>
                ) : (
                  <p className="mt-6 text-sm text-stone-400">Bạn chỉ có quyền xem phiên này.</p>
                )}
              </>
            )}
          </section>
        </div>
      )}

      <FinanceFooter />

      {notice && (
        <div role="status" className="fixed bottom-6 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border border-amber-300/30 bg-[#0a2537] px-4 py-3 text-sm text-stone-100 shadow-[0_16px_40px_rgb(1_10_17/0.6)]">
          <Icon name="check_circle" className="mt-px text-lg text-amber-300" />
          {notice}
        </div>
      )}

      {selected && verdict && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={closeDialog}
          onConfirm={(note) => void submit(note)}
          title={VERDICT_DIALOG[verdict].title}
          description={VERDICT_DIALOG[verdict].description}
          label={VERDICT_DIALOG[verdict].label}
          placeholder={VERDICT_DIALOG[verdict].placeholder}
          requiredMessage="Vui lòng ghi căn cứ xác minh."
          submitLabel={VERDICT_DIALOG[verdict].submit}
          tone={verdict === 'GATEWAY_ERROR' ? 'primary' : 'danger'}
        />
      )}
    </div>
  )
}
