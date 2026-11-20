import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { FinanceFooter, Money, PayoutSourceChip } from '../components/finance/FinancePanels'
import { financeCard, financePill, financeTag } from '../components/finance/financeStyles'
import { RejectReviewDialog } from '../components/staff/RejectReviewDialog'
import { useNow } from '../hooks/useNow'
import { getErrorMessage } from '../services/apiError'
import { financeService } from '../services/financeService'
import { useAuth } from '../state/authStore'
import type { PayoutDetail } from '../types/finance'
import { formatVnDateTime } from '../utils/finance'
import { formatRate, pad2 } from '../utils/format'
import { hasPermission } from '../utils/permissions'
import { STAFF_FINANCE_PATHS, staffPayoutDetailPath } from '../utils/staffPaths'

interface QueueData {
  pending: PayoutDetail[]
  approvedToday: number
  approvedTodayAmount: number
  /** null = Đặc tả v0.7 bỏ duyệt kép, giải ngân một bước */
  threshold: number | null
}

const vnDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

async function load(): Promise<QueueData> {
  const [dash, pending, released] = await Promise.all([
    financeService.getFinanceDashboard(),
    financeService.listPayouts({ status: 'PENDING_APPROVAL', size: 100 }),
    financeService.listPayouts({ status: 'RELEASED', size: 100 }),
  ])
  // Chi tiết để có tài khoản nhận và cơ cấu phí
  const details = await Promise.all(pending.data.map((p) => financeService.getPayout(p.payout_id)))
  const today = vnDay(new Date().toISOString())
  const dualToday = released.data.filter((p) => p.required_approvals >= 2 && p.approvals.length >= 2 && vnDay(p.approvals[p.approvals.length - 1].at) === today)
  return {
    pending: details.sort((a, b) => Date.parse(a.approvals[0]?.at ?? a.created_at) - Date.parse(b.approvals[0]?.at ?? b.created_at)),
    approvedToday: dualToday.length,
    approvedTodayAmount: dualToday.reduce((s, p) => s + p.net_amount, 0),
    threshold: dash.dual_approval_threshold,
  }
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return parts.slice(-2).map((p) => p[0]).join('').toUpperCase()
}

function timeAgo(iso: string, now: number) {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  if (m < 60) return `${m} phút trước`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h} giờ trước` : `${Math.floor(h / 24)} ngày trước`
}

function Kpi({ label, sub, icon, children, foot, tone }: { label: string; sub: string; icon: string; children: React.ReactNode; foot: React.ReactNode; tone?: 'coral' }) {
  return (
    <div className={`${financeCard} flex flex-col gap-3 p-5 ${tone === 'coral' ? 'border-red-400/30' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-200">{label}</p>
          <p className="mt-0.5 text-xs text-stone-400">{sub}</p>
        </div>
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#0a2537] text-stone-300">
          <Icon name={icon} className="text-xl" />
        </span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2">{children}</div>
      <div className="mt-auto border-t border-white/5 pt-3 text-xs text-stone-400">{foot}</div>
    </div>
  )
}

function ApproveDialog({ item, busy, error, onCancel, onConfirm }: { item: PayoutDetail; busy: boolean; error: string | null; onCancel: () => void; onConfirm: () => void }) {
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])
  const l1 = item.approvals[0]
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <div role="dialog" aria-modal="true" aria-labelledby="approve-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-xl border border-amber-300/20 bg-[#061b2a] p-6">
        <p className="font-mono text-xs uppercase tracking-[0.1em] text-amber-300">Duyệt cấp 2 · giải ngân ngay</p>
        <h2 id="approve-title" className="mt-1 text-xl font-bold text-stone-50">Xác nhận giải ngân</h2>
        <dl className="mt-4 space-y-2 rounded-lg bg-[#03111c] p-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-stone-400">Người nhận</dt>
            <dd className="text-right font-semibold text-stone-50">{item.seller_name}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-stone-400">Tài khoản</dt>
            <dd className="font-mono text-stone-100">{item.payee_account}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-stone-400">Cấp 1 đã ký</dt>
            <dd className="text-right text-stone-100">{l1 ? `${l1.name} · ${formatVnDateTime(l1.at)}` : '—'}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-white/5 pt-2">
            <dt className="text-stone-400">Thực nhận</dt>
            <dd className="text-lg font-bold text-amber-300">
              <Money value={item.net_amount} />
            </dd>
          </div>
        </dl>
        <label className="mt-4 flex items-start gap-2 text-sm text-stone-200">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 size-4 accent-[#74dce5]" />
          Tôi đã kiểm tra độc lập số tiền, tài khoản nhận và chứng từ; tôi không phải người đề xuất khoản này.
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-semibold text-stone-200 disabled:opacity-50">
            Huỷ
          </button>
          <button type="button" onClick={onConfirm} disabled={!checked || busy} className="nx-gold min-h-10 px-4 disabled:opacity-50">
            {busy ? 'Đang giải ngân…' : 'Duyệt & giải ngân'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Duyệt kép (four-eyes): khoản giải ngân từ ngưỡng cần người thứ hai, khác người đề xuất, ký duyệt. */
export function StaffFinanceApprovalsPage() {
  const { user } = useAuth()
  const canApprove = hasPermission(user, 'PAYOUT.APPROVE')
  const now = useNow(30_000)
  const [data, setData] = useState<QueueData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [pending, setPending] = useState<{ kind: 'approve' | 'reject'; item: PayoutDetail } | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    load()
      .then((d) => {
        if (!active) return
        setData(d)
        setError(null)
      })
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [tick])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(id)
  }, [notice])

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true)
    setActionError(null)
    try {
      await action()
      setPending(null)
      setNotice(message)
      setTick((t) => t + 1)
    } catch (c) {
      setActionError(getErrorMessage(c))
    } finally {
      setBusy(false)
    }
  }

  const rows = data?.pending ?? null
  const mine = rows?.filter((r) => r.proposed_by_me) ?? []
  const waiting = rows?.filter((r) => !r.proposed_by_me) ?? []
  const waitingSum = waiting.reduce((s, r) => s + r.net_amount, 0)
  const mineSum = mine.reduce((s, r) => s + r.net_amount, 0)
  const me = user?.full_name || user?.user_name

  return (
    <div className="flex flex-col gap-6">
      <section className={`${financeCard} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-start gap-4">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-amber-300/10 text-amber-300">
            <Icon name="shield_lock" className="text-2xl" />
          </span>
          <div>
            <p className="flex flex-wrap gap-2">
              <span className={`${financeTag} border-amber-300/30 bg-amber-300/10 text-amber-300`}>
                <span aria-hidden className="mr-1.5 size-1.5 rounded-full bg-current" /> Duyệt kép đang bật
              </span>
              {waiting.length > 0 && <span className={`${financeTag} border-red-400/40 bg-red-900/70 text-red-300`}>Cần duyệt {pad2(waiting.length)} khoản</span>}
            </p>
            <h1 className="bm-ui-title mt-2 text-[1.75rem] text-stone-50 sm:text-[2.25rem]">Duyệt kép giải ngân</h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-stone-300">
              {data && data.threshold == null ? (
                <>Đặc tả v0.7 đã bỏ duyệt kép: khoản đủ điều kiện được <b className="text-amber-300">giải ngân một bước</b> ở màn Giải ngân, có ghi nhật ký audit. Bạn đang đăng nhập với tư cách <b className="text-stone-50">{me}</b>.</>
              ) : (
                <>Mọi khoản giải ngân từ <b className="text-stone-50">{data && data.threshold != null ? <Money value={data.threshold} /> : '…'}</b> phải qua 2 người Tài chính độc lập: một người đề xuất (cấp 1) và một
                người khác duyệt (cấp 2) theo <b className="text-amber-300">nguyên tắc bốn mắt</b>. Bạn đang đăng nhập với tư cách <b className="text-stone-50">{me}</b>.</>
              )}
            </p>
          </div>
        </div>
        <Link
          to={STAFF_FINANCE_PATHS.payouts}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-lg border border-amber-300/30 px-3 text-sm font-semibold text-amber-300 hover:bg-amber-300/10 sm:self-auto"
        >
          Tất cả khoản giải ngân <Icon name="arrow_forward" className="text-base" />
        </Link>
      </section>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
          <span>Không tải được hàng đợi duyệt. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Tổng quan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Chờ duyệt cấp 2" sub="Bạn có thể duyệt" icon="pending_actions" tone="coral" foot={<span className="text-red-300">Giải ngân ngay khi người thứ hai ký</span>}>
          <span className="text-[2.25rem] font-bold leading-none text-red-300 tabular-nums">{data ? pad2(waiting.length) : '–'}</span>
          <span className="text-sm text-stone-300">khoản ·</span>
          <span className="text-base font-bold text-stone-50">{data ? <Money value={waitingSum} /> : '…'}</span>
        </Kpi>
        <Kpi label="Bạn là người đề xuất" sub="Khoá duyệt chéo" icon="lock" foot="Chờ một nhân viên Tài chính khác duyệt">
          <span className="text-[2.25rem] font-bold leading-none text-stone-50 tabular-nums">{data ? pad2(mine.length) : '–'}</span>
          <span className="text-sm text-stone-300">khoản ·</span>
          <span className="text-base font-bold text-stone-50">{data ? <Money value={mineSum} /> : '…'}</span>
        </Kpi>
        <Kpi label="Đã duyệt kép hôm nay" sub="Hoàn tất 2 cấp" icon="verified" foot="Đã chuyển lệnh sang ngân hàng">
          <span className="text-[2.25rem] font-bold leading-none text-amber-300 tabular-nums">{data ? pad2(data.approvedToday) : '–'}</span>
          <span className="text-sm text-stone-300">khoản ·</span>
          <span className="text-base font-bold text-amber-300">{data ? <Money value={data.approvedTodayAmount} /> : '…'}</span>
        </Kpi>
        <Kpi label="Ngưỡng duyệt kép" sub="Thực nhận từ mức này" icon="tune" foot="Quyền thay đổi: Ban Giám đốc">
          <span className="text-[1.75rem] font-bold leading-none text-stone-50 tabular-nums">{data ? (data.threshold == null ? 'Không áp dụng' : <Money value={data.threshold} />) : '–'}</span>
        </Kpi>
      </section>

      <section aria-labelledby="queue-title" className={`${financeCard} overflow-hidden`}>
        <div className="flex flex-col gap-2 border-b border-white/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="queue-title" className="flex items-center gap-2 text-lg font-bold text-stone-50">
            <Icon name="checklist" className="text-xl text-amber-300" />
            Khoản giải ngân chờ duyệt cấp 2
            <span className="rounded bg-[#0a2537] px-2 py-0.5 font-mono text-xs text-amber-300">{rows?.length ?? 0} yêu cầu</span>
          </h2>
          <p className="flex items-center gap-1.5 text-xs text-stone-400">
            <span aria-hidden className="size-1.5 rounded-full bg-amber-300" /> Khoá tự động: người đề xuất không thể tự duyệt
          </p>
        </div>

        {!rows && !error && <div className="m-5 h-64 animate-pulse rounded-lg bg-white/[0.03]" />}
        {rows && rows.length === 0 && (
          <p className="flex flex-col items-center gap-2 py-16 text-center text-sm text-stone-400">
            <Icon name="task_alt" className="text-3xl text-amber-300" />
            Không còn khoản nào chờ duyệt cấp 2.
          </p>
        )}
        {rows && rows.length > 0 && (
          <ul className="flex flex-col">
            {rows.map((r) => {
              const l1 = r.approvals[0]
              const locked = r.proposed_by_me
              return (
                <li
                  key={r.payout_id}
                  className={`grid gap-4 border-b border-white/5 p-5 last:border-b-0 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_auto] lg:items-start ${
                    locked ? 'bg-[#03111c]/40' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <PayoutSourceChip source={r.source} />
                      {locked && <span className={`${financeTag} border-white/10 bg-[#0a2537] text-stone-300`}>Bạn là người đề xuất</span>}
                    </p>
                    <Link to={staffPayoutDetailPath(r.payout_id)} className="mt-1.5 line-clamp-2 block text-base font-semibold text-stone-50 hover:text-amber-300">
                      {r.product_name}
                    </Link>
                  </div>
                  <div className="text-sm">
                    <p className="text-xs uppercase tracking-[0.06em] text-stone-400">Người thụ hưởng</p>
                    <p className="mt-0.5 font-semibold text-stone-50">{r.seller_name}</p>
                    <p className="flex items-center gap-1 font-mono text-xs text-stone-400">
                      <Icon name="account_balance" className="text-sm!" />
                      {r.payee_account}
                    </p>
                  </div>
                  <dl className="space-y-1 font-mono text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-stone-400">Giá bán</dt>
                      <dd className="text-stone-200">
                        <Money value={r.gross_amount} />
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-orange-300">Hoa hồng ({formatRate(r.commission_rate, 0)})</dt>
                      <dd className="text-orange-300">
                        −<Money value={r.commission} />
                      </dd>
                    </div>
                    {r.infra_fee > 0 && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-orange-300">Phí hạ tầng</dt>
                        <dd className="text-orange-300">
                          −<Money value={r.infra_fee} />
                        </dd>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between gap-2 border-t border-white/5 pt-1">
                      <dt className="font-sans text-stone-300">Thực nhận</dt>
                      <dd className="font-sans text-lg font-bold text-amber-300">
                        <Money value={r.net_amount} />
                      </dd>
                    </div>
                  </dl>
                  <div className="flex items-start gap-2 text-sm">
                    {l1 ? (
                      <>
                        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-[#0a2537] text-xs font-bold text-amber-300">{initials(l1.name)}</span>
                        <span>
                          <span className="block text-xs uppercase tracking-[0.06em] text-stone-400">Người duyệt cấp 1</span>
                          <span className="block font-semibold text-stone-50">
                            {l1.name}
                            {locked && ' (bạn)'}
                          </span>
                          <span className="block text-xs text-stone-400">
                            {l1.title} · {timeAgo(l1.at, now)}
                          </span>
                        </span>
                      </>
                    ) : (
                      <span className="text-stone-400">Chưa có người đề xuất</span>
                    )}
                  </div>
                  <div className="flex flex-row items-center gap-2 lg:flex-col lg:items-end">
                    <span className={`${financePill} ${locked ? 'border-white/10 bg-[#0a2537] text-stone-300' : 'border-red-400/40 bg-red-900/70 text-red-300'}`}>
                      {locked ? 'Khoá chéo' : 'Chờ cấp 2'}
                    </span>
                    {locked ? (
                      <span className="inline-flex items-center gap-1 text-xs text-stone-400">
                        <Icon name="lock" className="text-sm!" /> Chờ người khác duyệt
                      </span>
                    ) : canApprove ? (
                      <span className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null)
                            setPending({ kind: 'reject', item: r })
                          }}
                          className="min-h-9 rounded-lg border border-white/10 bg-[#0a2537] px-3 text-sm font-semibold text-stone-100 hover:border-red-400/50 hover:text-red-300"
                        >
                          Từ chối
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null)
                            setPending({ kind: 'approve', item: r })
                          }}
                          className="nx-gold inline-flex min-h-9 items-center gap-1 px-3 text-sm"
                        >
                          <Icon name="verified" className="text-base" /> Duyệt
                        </button>
                      </span>
                    ) : (
                      <span className="text-xs text-stone-400">Chỉ có quyền xem</span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {rows && rows.length > 0 && (
          <p className="border-t border-white/5 px-5 py-3 font-mono text-xs text-stone-400">
            {rows.length} khoản chờ duyệt cấp 2 · cũ nhất lên trước
          </p>
        )}
      </section>

      <FinanceFooter />

      {notice && (
        <div role="status" className="fixed bottom-6 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border border-amber-300/30 bg-[#0a2537] px-4 py-3 text-sm text-stone-100 shadow-[0_16px_40px_rgb(1_10_17/0.6)]">
          <Icon name="check_circle" className="mt-px text-lg text-amber-300" />
          {notice}
        </div>
      )}
      {pending?.kind === 'approve' && (
        <ApproveDialog
          item={pending.item}
          busy={busy}
          error={actionError}
          onCancel={() => setPending(null)}
          onConfirm={() =>
            void run(() => financeService.approvePayout(pending.item.payout_id), `Đã duyệt cấp 2 và giải ngân cho ${pending.item.seller_name}.`)
          }
        />
      )}
      {pending?.kind === 'reject' && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={() => setPending(null)}
          onConfirm={(reason) => void run(() => financeService.holdPayout(pending.item.payout_id, reason), `Đã từ chối và tạm giữ khoản của ${pending.item.seller_name}.`)}
          title="Từ chối duyệt cấp 2"
          description="Khoản giải ngân chuyển sang tạm giữ, người đề xuất phải kiểm tra lại và đề xuất lần nữa."
          label="Lý do từ chối"
          placeholder="Ví dụ: Tài khoản nhận không khớp hồ sơ người bán, cần xác minh lại…"
          requiredMessage="Vui lòng nhập lý do từ chối."
          submitLabel="Từ chối & tạm giữ"
        />
      )}
    </div>
  )
}
