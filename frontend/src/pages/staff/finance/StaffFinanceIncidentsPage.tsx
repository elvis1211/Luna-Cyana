import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../../../components/common/Icon'
import { FinanceFooter, Money } from '../../../components/staff/finance/FinancePanels'
import { financeCard, financePill, financeTag } from '../../../components/staff/finance/financeStyles'
import { useNow } from '../../../hooks/useNow'
import { getErrorMessage } from '../../../services/apiError'
import { financeService } from '../../../services/financeService'
import { useAuth } from '../../../state/authStore'
import type { FailedPaymentAttempt, GatewayCase, GatewayCaseStatus, GatewayVerdict } from '../../../types/finance'
import { formatVnDateTime } from '../../../utils/finance'
import { pad2 } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

/** Còn dưới mức này thì coi là khẩn cấp */
const URGENT_MS = 2 * 3_600_000
/** Mức gia hạn mặc định nếu backend chưa trả extension_hours (đề xuất) */
const DEFAULT_EXTENSION_HOURS = 12
const MIN_NOTE = 20

const STATUS: Record<GatewayCaseStatus, { label: string; className: string }> = {
  PENDING: { label: 'Chờ xác minh', className: 'border-white/10 bg-luna-card text-luna-text' },
  GATEWAY_ERROR: { label: 'Đã miễn chế tài', className: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary' },
  NOT_GATEWAY_ERROR: { label: 'Bác bỏ', className: 'border-luna-danger/40 bg-luna-danger-fill/50 text-luna-danger' },
}

type Kind = 'GATEWAY' | 'BANK' | 'CUSTOMER'
/** Phân loại một lần thanh toán lỗi theo mã: lỗi hạ tầng cổng, ngân hàng từ chối / không phản hồi, hoặc do người mua */
function attemptKind(a: FailedPaymentAttempt): Kind {
  if (a.response_code === '99' || /GATEWAY|_50\d|UNAVAILABLE/.test(a.error_code)) return 'GATEWAY'
  if (a.response_code === '91' || /BANK|DECLINED/.test(a.error_code)) return 'BANK'
  return 'CUSTOMER'
}
const KIND_META: Record<Kind, { label: string; cls: string }> = {
  GATEWAY: { label: 'Lỗi hạ tầng cổng', cls: 'bg-luna-danger-fill text-luna-danger' },
  BANK: { label: 'Ngân hàng không phản hồi / từ chối', cls: 'bg-luna-warning/15 text-luna-warning' },
  CUSTOMER: { label: 'Phía người mua', cls: 'bg-white/5 text-luna-body' },
}

type Filter = 'ALL' | 'URGENT' | 'GATEWAY' | 'BANK'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'URGENT', label: 'Khẩn cấp (< 2h)' },
  { id: 'GATEWAY', label: 'Lỗi hạ tầng cổng' },
  { id: 'BANK', label: 'Ngân hàng từ chối' },
]

function matches(c: GatewayCase, f: Filter, now: number) {
  if (f === 'ALL') return true
  if (f === 'URGENT') return c.status === 'PENDING' && Date.parse(c.deadline_at) - now < URGENT_MS && Date.parse(c.deadline_at) > now
  return c.attempts.some((a) => attemptKind(a) === f)
}

function countdown(deadline: string, now: number) {
  const left = Math.max(0, Date.parse(deadline) - now)
  const s = Math.floor(left / 1000)
  return { left, text: `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}` }
}

function Countdown({ deadline, now, prefix = 'Còn ' }: { deadline: string; now: number; prefix?: string }) {
  const { left, text } = countdown(deadline, now)
  const tone = left === 0 ? 'bg-luna-card text-luna-muted' : left < URGENT_MS ? 'bg-luna-danger-fill text-luna-danger' : 'bg-luna-card text-luna-primary'
  return <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-1 font-mono text-xs tabular-nums ${tone}`}>{left === 0 ? 'Đã quá hạn' : `${prefix}${text}`}</span>
}

function Kpi({ label, icon, value, unit, foot, tone }: { label: string; icon: string; value: string; unit: string; foot: React.ReactNode; tone: 'cyan' | 'green' | 'coral' | 'plain' }) {
  const color = { cyan: 'text-luna-primary', green: 'text-luna-success', coral: 'text-luna-danger', plain: 'text-luna-text' }[tone]
  return (
    <div className={`${financeCard} flex flex-col gap-3 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-luna-body">{label}</p>
        <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-lg bg-luna-card ${color}`}>
          <Icon name={icon} className="text-xl" />
        </span>
      </div>
      <p className="flex items-baseline gap-2">
        <span className={`text-[2.25rem] font-bold leading-none tabular-nums ${color}`}>{value}</span>
        <span className="text-sm text-luna-body">{unit}</span>
      </p>
      <div className="text-xs text-luna-muted">{foot}</div>
    </div>
  )
}

/** "14 phút 50 giây" */
function span(ms: number) {
  const s = Math.round(Math.abs(ms) / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h} giờ ${m} phút` : `${m} phút ${s % 60} giây`
}

function exportCsv(cases: GatewayCase[]) {
  const cell = (v: unknown) => {
    const t = String(v ?? '')
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const header = ['Sản phẩm', 'Người thắng', 'Giá chốt', 'Tiền cọc', 'Hạn thanh toán', 'Trạng thái', 'Số lần lỗi', 'Mã lỗi gần nhất', 'Người xác minh', 'Căn cứ']
  const rows = cases.map((c) => {
    const last = c.attempts[c.attempts.length - 1]
    return [c.product_name, c.winner_alias, c.hammer_price, c.deposit, formatVnDateTime(c.deadline_at), STATUS[c.status].label, c.attempts.length, last ? `${last.error_code}${last.response_code ? ` (${last.response_code})` : ''}` : '', c.decided_by ?? '', c.decision_note ?? '']
      .map(cell)
      .join(',')
  })
  const blob = new Blob(['﻿' + [header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'xac-minh-loi-cong-thanh-toan.csv'
  a.click()
  URL.revokeObjectURL(url)
}

function CaseCard({ c, active, now, onSelect }: { c: GatewayCase; active: boolean; now: number; onSelect: () => void }) {
  const last = c.attempts[c.attempts.length - 1]
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      className={`relative flex w-full flex-col gap-3 rounded-xl border p-4 text-left transition ${
        active ? 'border-luna-primary/40 bg-luna-card before:absolute before:inset-y-4 before:left-0 before:w-1 before:rounded-full before:bg-luna-primary' : 'border-white/5 bg-luna-surface hover:border-white/15'
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-base font-semibold text-luna-text">{c.product_name}</span>
          <span className="mt-0.5 block text-xs text-luna-muted">
            Người thắng: <b className="text-luna-text">{c.winner_alias}</b>
            {c.winner_tier && <span className="ml-1.5 rounded bg-luna-bg px-1.5 py-0.5 text-[10px] text-luna-body">{c.winner_tier}</span>}
          </span>
        </span>
        {c.status === 'PENDING' ? <Countdown deadline={c.deadline_at} now={now} /> : <span className={`${financePill} ${STATUS[c.status].className}`}>{STATUS[c.status].label}</span>}
      </span>
      <span className="grid grid-cols-2 gap-2 rounded-lg bg-luna-bg px-3 py-2 font-mono text-xs">
        <span className="text-luna-muted">Giá chốt</span>
        <span className="text-right text-luna-text">
          <Money value={c.hammer_price} />
        </span>
        <span className="text-luna-muted">Còn thiếu</span>
        <span className="text-right text-luna-danger">
          <Money value={c.hammer_price - c.deposit} />
        </span>
      </span>
      {last && (
        <span className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 text-luna-body">
            <Icon name="error" className="text-sm! text-luna-danger" />
            {c.attempts.length} lần thanh toán không thành công
          </span>
          <span className={`rounded px-1.5 py-0.5 font-mono ${KIND_META[attemptKind(last)].cls}`}>
            {last.response_code ? `VNPAY ${last.response_code}` : last.error_code}
          </span>
        </span>
      )}
    </button>
  )
}

/** Xác minh lỗi cổng thanh toán: người thắng chưa thanh toán trong 24 giờ, xác định có phải do cổng / ngân hàng để miễn chế tài. */
export function StaffFinanceIncidentsPage() {
  const { user } = useAuth()
  const canVerify = hasPermission(user, 'PAYOUT.APPROVE')
  const now = useNow()
  const [cases, setCases] = useState<GatewayCase[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<Filter>('ALL')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [verdict, setVerdict] = useState<GatewayVerdict | null>(null)
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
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
    const id = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(id)
  }, [notice])

  const visible = cases?.filter((c) => matches(c, filter, now)) ?? null
  const selected = cases?.find((c) => c.case_id === selectedId) ?? visible?.find((c) => c.status === 'PENDING') ?? visible?.[0] ?? null
  const pending = cases?.filter((c) => c.status === 'PENDING') ?? []
  const urgent = pending.filter((c) => Date.parse(c.deadline_at) - now < URGENT_MS && Date.parse(c.deadline_at) > now).length
  const exempted = cases?.filter((c) => c.status === 'GATEWAY_ERROR').length ?? 0
  const rejected = cases?.filter((c) => c.status === 'NOT_GATEWAY_ERROR').length ?? 0
  const decided = cases?.filter((c) => c.decided_at && c.attempts.length) ?? []
  const avgMin = decided.length
    ? decided.reduce((s, c) => s + (Date.parse(c.decided_at!) - Date.parse(c.attempts[c.attempts.length - 1].at)), 0) / decided.length / 60_000
    : null
  const extension = selected?.extension_hours ?? DEFAULT_EXTENSION_HOURS
  const suggested: GatewayVerdict | null = selected ? (selected.attempts.some((a) => attemptKind(a) !== 'CUSTOMER') ? 'GATEWAY_ERROR' : 'NOT_GATEWAY_ERROR') : null
  const expired = selected ? Date.parse(selected.deadline_at) <= now : false
  const lastAttempt = selected?.attempts[selected.attempts.length - 1]
  const baseDeadline = selected?.original_deadline_at ?? selected?.deadline_at
  const lead = lastAttempt && baseDeadline ? Date.parse(baseDeadline) - Date.parse(lastAttempt.at) : null

  function choose(id: string) {
    setSelectedId(id)
    setVerdict(null)
    setNote('')
    setFormError(null)
  }

  async function submit() {
    if (!selected) return
    if (!verdict) return setFormError('Chọn kết luận xác minh.')
    if (note.trim().length < MIN_NOTE) return setFormError(`Ghi lý do và căn cứ kỹ thuật, tối thiểu ${MIN_NOTE} ký tự.`)
    setBusy(true)
    setFormError(null)
    try {
      const next = await financeService.verifyGatewayCase(selected.case_id, { verdict, note: note.trim() })
      setCases((prev) => prev?.map((c) => (c.case_id === next.case_id ? next : c)) ?? prev)
      setSelectedId(next.case_id)
      setVerdict(null)
      setNote('')
      setNotice(
        verdict === 'GATEWAY_ERROR'
          ? `Đã xác nhận lỗi hệ thống: không tịch thu cọc, không trừ uy tín, người thắng được gia hạn ${extension} giờ.`
          : 'Đã xác minh không phải lỗi hệ thống: tiếp tục áp dụng quy trình quá hạn thanh toán.',
      )
      backToMyTasks(`Đã xác minh sự cố ${next.case_id}.`)
    } catch (cause) {
      setFormError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 rounded-md border border-luna-primary/30 bg-luna-primary/5 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-luna-primary">
            <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Hàng đợi rà soát cổng thanh toán
          </p>
          <h1 className="bm-ui-title mt-2 text-[2rem] text-luna-text sm:text-[2.5rem]">Xác minh lỗi cổng thanh toán</h1>
          <p className="mt-1 max-w-3xl text-base text-luna-body">
            Thẩm định các giao dịch người thắng đấu giá gặp sự cố kết nối, đối soát mã lỗi VNPAY và mốc thời gian trước hạn 24 giờ để bảo đảm quyền lợi chính đáng cho khách hàng.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={reload} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:text-luna-primary">
            <Icon name="sync" className="text-lg" /> Làm mới
          </button>
          <button
            type="button"
            disabled={!cases?.length}
            onClick={() => cases && exportCsv(cases)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:text-luna-primary disabled:opacity-50"
          >
            <Icon name="download" className="text-lg" /> Xuất nhật ký
          </button>
        </div>
      </header>

      <section className={`${financeCard} flex items-start gap-4 p-5`}>
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-luna-primary/10 text-luna-primary">
          <Icon name="gavel" className="text-2xl" />
        </span>
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-luna-primary">
            Quy tắc không phạt khi lỗi cổng
            <span className={`${financeTag} border-white/10 bg-luna-card text-luna-body`}>Mức đề xuất</span>
          </h2>
          <p className="mt-1 text-sm leading-6 text-luna-body">
            Khi xác minh lỗi do hạ tầng đối tác (cổng VNPAY / ngân hàng liên kết), không tịch thu cọc và không trừ điểm uy tín; người thắng được gia hạn thêm {extension} giờ để hoàn tất
            thanh toán. Lỗi phía người mua tiếp tục áp dụng quy trình quá hạn.
          </p>
        </div>
      </section>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được danh sách phiên. {error}</span>
          <button type="button" onClick={reload} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Tổng quan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Hồ sơ chờ xác minh"
          icon="pending_actions"
          tone="cyan"
          value={cases ? pad2(pending.length) : '–'}
          unit="phiên cần rà soát"
          foot={urgent ? <span className="flex items-center gap-1 text-luna-danger"><Icon name="warning" className="text-sm!" /> {pad2(urgent)} phiên còn dưới 2 giờ</span> : 'Không có phiên sắp hết hạn'}
        />
        <Kpi label="Đã miễn chế tài (lỗi cổng)" icon="verified" tone="green" value={cases ? pad2(exempted) : '–'} unit="phiên" foot="Bảo lưu quyền trúng đấu giá" />
        <Kpi label="Bác bỏ (lỗi từ người mua)" icon="block" tone="coral" value={cases ? pad2(rejected) : '–'} unit="phiên" foot="Xử lý phạt cọc theo quy định" />
        <Kpi
          label="Thời gian xử lý trung bình"
          icon="timer"
          tone="plain"
          value={avgMin === null ? '—' : avgMin.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}
          unit="phút / hồ sơ"
          foot="Tính từ lần lỗi cuối tới lúc kết luận"
        />
      </section>

      {cases && cases.length === 0 ? (
        <section className={`${financeCard} flex flex-col items-center gap-3 px-6 py-16 text-center`}>
          <Icon name="verified" className="text-4xl! text-luna-primary" />
          <h2 className="text-xl font-bold text-luna-text">Không có phiên nào cần xác minh</h2>
          <p className="text-sm text-luna-muted">Các phiên có giao dịch lỗi cổng thanh toán sẽ xuất hiện ở đây.</p>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <section aria-labelledby="cases-title" className="flex flex-col gap-3">
            <div className={`${financeCard} p-4`}>
              <h2 id="cases-title" className="flex items-center justify-between gap-2 text-lg font-bold text-luna-text">
                Danh sách nghi vấn
                <span className="rounded bg-luna-card px-2 py-0.5 font-mono text-xs text-luna-body">{visible?.length ?? 0} mục</span>
              </h2>
              <div role="tablist" aria-label="Lọc hồ sơ" className="mt-3 flex flex-wrap gap-1.5">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={filter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={`min-h-8 rounded-md px-2.5 text-xs font-semibold ${filter === f.id ? 'bg-luna-primary text-luna-on-primary' : 'bg-luna-bg text-luna-body hover:text-luna-text'}`}
                  >
                    {f.label} ({cases?.filter((c) => matches(c, f.id, now)).length ?? 0})
                  </button>
                ))}
              </div>
            </div>
            {!cases && Array.from({ length: 3 }, (_, i) => <div key={i} className="h-36 animate-pulse rounded-xl bg-white/[0.03]" />)}
            {visible?.map((c) => <CaseCard key={c.case_id} c={c} active={c.case_id === selected?.case_id} now={now} onSelect={() => choose(c.case_id)} />)}
            {visible?.length === 0 && <p className="py-8 text-center text-sm text-luna-muted">Không có hồ sơ nào trong nhóm này.</p>}
          </section>

          {selected ? (
            <div className="flex min-w-0 flex-col gap-5">
              <section aria-labelledby="case-title" className={`${financeCard} flex flex-col gap-5 p-6`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs uppercase tracking-[0.1em] text-luna-primary">Hồ sơ đối soát kỹ thuật</p>
                    <h2 id="case-title" className="mt-1 text-xl font-bold text-luna-text">{selected.product_name}</h2>
                  </div>
                  <span className={`${financePill} ${STATUS[selected.status].className}`}>{STATUS[selected.status].label}</span>
                </div>

                <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div className="rounded-lg bg-luna-bg/70 px-3 py-2.5">
                    <dt className="text-xs uppercase tracking-[0.06em] text-luna-muted">Người thắng</dt>
                    <dd className="mt-1 font-semibold text-luna-text">{selected.winner_alias}</dd>
                    {selected.winner_tier && <dd className="text-xs text-luna-muted">{selected.winner_tier}</dd>}
                  </div>
                  <div className="rounded-lg bg-luna-bg/70 px-3 py-2.5">
                    <dt className="text-xs uppercase tracking-[0.06em] text-luna-muted">Điểm uy tín</dt>
                    <dd className="mt-1 font-mono font-semibold text-luna-success">{selected.reputation_score ?? '—'} / 100</dd>
                    {selected.reputation_score === 100 && <dd className="text-xs text-luna-muted">Chưa từng vi phạm</dd>}
                  </div>
                  <div className="rounded-lg bg-luna-bg/70 px-3 py-2.5">
                    <dt className="text-xs uppercase tracking-[0.06em] text-luna-muted">Tiền cọc</dt>
                    <dd className="mt-1 font-semibold text-luna-text">
                      <Money value={selected.deposit} unitClassName="text-xs text-luna-muted" />
                    </dd>
                    <dd className="text-xs text-luna-success">Đang giữ</dd>
                  </div>
                  <div className="rounded-lg bg-luna-bg/70 px-3 py-2.5">
                    <dt className="text-xs uppercase tracking-[0.06em] text-luna-muted">Hạn 24h gốc</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-luna-danger">{baseDeadline ? formatVnDateTime(baseDeadline) : '—'}</dd>
                    {selected.status === 'PENDING' && <dd className="mt-1"><Countdown deadline={selected.deadline_at} now={now} /></dd>}
                  </div>
                </dl>

                {lastAttempt && lead !== null && (
                  <div className="rounded-xl border border-white/5 bg-luna-bg p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold text-luna-text">
                      <Icon name="schedule" className="text-lg text-luna-primary" /> Minh chứng đối chiếu mốc thời gian
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/5 bg-luna-surface px-3 py-2.5">
                      <span className="text-sm text-luna-body">
                        Lần thanh toán cuối: <b className="font-mono text-luna-text">{formatVnDateTime(lastAttempt.at)}</b>
                      </span>
                      <span className={`rounded-md px-2 py-1 font-mono text-xs font-semibold ${lead > 0 ? 'bg-luna-success/10 text-luna-success' : 'bg-luna-danger-fill text-luna-danger'}`}>
                        {lead > 0 ? `Trước hạn ${span(lead)}` : `Sau hạn ${span(lead)}`}
                      </span>
                    </div>
                    {selected.account_hold && (
                      <p className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-luna-success/[0.06] px-3 py-2 text-sm">
                        <span className="flex items-center gap-2 text-luna-success">
                          <Icon name="account_balance" className="text-base" /> Tài khoản khách đã bị phong toả{' '}
                          <Money value={selected.account_hold.amount} className="font-semibold" />
                        </span>
                        <span className="font-mono text-xs text-luna-warning">IPN: {selected.account_hold.ipn_status}</span>
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <h3 className="flex items-center justify-between gap-2 text-sm font-bold uppercase tracking-[0.06em] text-luna-text">
                    Lịch sử thanh toán & mã phản hồi
                    <span className="font-mono text-xs font-normal normal-case text-luna-muted">{selected.attempts.length} lần thử</span>
                  </h3>
                  <ol className="mt-3 flex flex-col gap-2">
                    {selected.attempts.map((a) => {
                      const k = attemptKind(a)
                      return (
                        <li key={a.attempt_no} className={`flex gap-3 rounded-lg border p-3 ${k === 'GATEWAY' ? 'border-luna-danger/30 bg-luna-danger-fill/20' : 'border-white/5 bg-luna-bg/60'}`}>
                          <span className={`grid size-7 shrink-0 place-items-center rounded-md font-mono text-xs font-bold ${k === 'GATEWAY' ? 'bg-luna-danger text-luna-on-primary' : 'bg-luna-card text-luna-text'}`}>{a.attempt_no}</span>
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-xs text-luna-text">
                                {formatVnDateTime(a.at)} · {a.channel ?? a.gateway}
                              </span>
                              <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${KIND_META[k].cls}`}>
                                {a.response_code ? `Code ${a.response_code}` : a.error_code}
                              </span>
                            </p>
                            <p className="mt-1 text-sm text-luna-body">{a.reason}</p>
                            <p className="mt-0.5 text-[11px] text-luna-muted">{KIND_META[k].label} · {a.error_code}</p>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              </section>

              <section aria-labelledby="verdict-title" className={`${financeCard} flex flex-col gap-4 p-6`}>
                <h2 id="verdict-title" className="flex items-center gap-2 text-lg font-bold text-luna-primary">
                  <Icon name="fact_check" className="text-xl" /> Kết luận thẩm định & xác nhận
                </h2>

                {selected.status !== 'PENDING' ? (
                  <div role="status" className={`rounded-xl border px-5 py-4 ${selected.status === 'GATEWAY_ERROR' ? 'border-luna-primary/30 bg-luna-primary/5' : 'border-luna-danger/30 bg-luna-danger-fill/20'}`}>
                    <p className={`flex items-center gap-2 font-semibold ${selected.status === 'GATEWAY_ERROR' ? 'text-luna-primary' : 'text-luna-danger'}`}>
                      <Icon name={selected.status === 'GATEWAY_ERROR' ? 'check_circle' : 'cancel'} className="text-xl" />
                      {selected.status === 'GATEWAY_ERROR' ? 'Đã xác nhận lỗi hệ thống, không áp chế tài' : 'Không phải lỗi hệ thống, tiếp tục xử lý chế tài'}
                    </p>
                    <p className="mt-1.5 pl-7 text-sm text-luna-body">
                      {selected.status === 'GATEWAY_ERROR'
                        ? `Hạn thanh toán mới: ${formatVnDateTime(selected.deadline_at)}.`
                        : 'Quá hạn mà chưa thanh toán đủ: huỷ đơn, tịch thu cọc, chuyển lô cho người kế tiếp.'}
                    </p>
                    {selected.decided_by && selected.decided_at && (
                      <p className="mt-1 pl-7 text-xs text-luna-muted">
                        {selected.decided_by} · {formatVnDateTime(selected.decided_at)}
                        {selected.decision_note && ` — ${selected.decision_note}`}
                      </p>
                    )}
                  </div>
                ) : expired ? (
                  <p className="rounded-lg border border-white/10 px-4 py-3 text-sm text-luna-muted">Đã quá hạn thanh toán, không thể xác minh phiên này.</p>
                ) : !canVerify ? (
                  <p className="text-sm text-luna-muted">Bạn chỉ có quyền xem hồ sơ này.</p>
                ) : (
                  <>
                    <fieldset className="flex flex-col gap-3">
                      <legend className="sr-only">Kết luận</legend>
                      {(
                        [
                          ['GATEWAY_ERROR', 'Xác nhận lỗi hệ thống — không áp chế tài', `Ghi nhận sự cố kết nối cổng thanh toán là bất khả kháng: giữ nguyên tiền cọc và không trừ điểm uy tín, gia hạn thêm ${extension} giờ để người thắng hoàn tất giao dịch.`],
                          ['NOT_GATEWAY_ERROR', 'Không phải lỗi hệ thống — tiếp tục xử lý chế tài', 'Lỗi phát sinh từ phía người mua (số dư không đủ, cố tình trì hoãn). Tiếp tục áp dụng quy trình quá hạn thanh toán theo điều lệ.'],
                        ] as const
                      ).map(([id, title, desc]) => (
                        <label
                          key={id}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                            verdict === id ? (id === 'GATEWAY_ERROR' ? 'border-luna-primary/50 bg-luna-primary/5' : 'border-luna-danger/50 bg-luna-danger-fill/20') : 'border-white/5 bg-luna-bg hover:border-white/15'
                          }`}
                        >
                          <input
                            type="radio"
                            name="verdict"
                            value={id}
                            checked={verdict === id}
                            onChange={() => {
                              setVerdict(id)
                              setFormError(null)
                            }}
                            className="mt-1 size-4 accent-luna-primary"
                          />
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-text">
                              {title}
                              {suggested === id && <span className="rounded bg-luna-success/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-luna-success">Đề xuất theo mã lỗi</span>}
                            </span>
                            <span className="mt-1 block text-sm leading-6 text-luna-body">{desc}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    <div>
                      <label htmlFor="verify-note" className="flex justify-between gap-2 text-sm font-semibold text-luna-text">
                        <span>
                          Lý do xác minh & căn cứ kỹ thuật <span className="text-luna-danger">*</span>
                        </span>
                        <span className="text-xs font-normal text-luna-muted">Lưu vĩnh viễn vào nhật ký audit</span>
                      </label>
                      <textarea
                        id="verify-note"
                        rows={4}
                        maxLength={1000}
                        value={note}
                        onChange={(e) => {
                          setNote(e.target.value)
                          if (formError && e.target.value.trim().length >= MIN_NOTE) setFormError(null)
                        }}
                        placeholder="Ví dụ: Nhật ký IPN của VNPAY ghi nhận mã lỗi 91 và HTTP 504 lúc 13:45:10, trước hạn chót; tài khoản khách đã bị phong toả đủ số tiền…"
                        className="mt-1.5 w-full resize-y rounded-lg border border-luna-line bg-luna-bg px-3 py-2.5 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:border-luna-primary focus:outline-none"
                      />
                    </div>
                    <p className="flex items-start gap-2 rounded-lg bg-luna-bg px-3 py-2 text-xs leading-5 text-luna-muted">
                      <Icon name="lock" className="text-sm!" />
                      Quyết định được ghi dưới tên {user?.full_name || user?.user_name} và tự động thông báo tới người thắng.
                    </p>
                    {formError && (
                      <p role="alert" className="flex items-center gap-2 text-sm text-luna-danger">
                        <Icon name="error" className="text-base" /> {formError}
                      </p>
                    )}
                    <button type="button" disabled={busy} onClick={() => void submit()} className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-4 disabled:opacity-60">
                      <Icon name="task_alt" className="text-xl" />
                      {busy ? 'Đang ghi nhận…' : 'Ký duyệt xác minh & cập nhật trạng thái'}
                    </button>
                  </>
                )}
              </section>
            </div>
          ) : (
            <div className={`${financeCard} h-96 animate-pulse`} />
          )}
        </div>
      )}

      <FinanceFooter />

      {notice && (
        <div role="status" className="fixed bottom-6 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border border-luna-primary/30 bg-luna-card px-4 py-3 text-sm text-luna-text shadow-[0_16px_40px_rgb(1_10_17/0.6)]">
          <Icon name="check_circle" className="mt-px text-lg text-luna-primary" />
          {notice}
        </div>
      )}
    </div>
  )
}
