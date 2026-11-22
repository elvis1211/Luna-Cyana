import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Notice, TaskStatusPill } from '../../components/admin/staffAdminUi'
import { GROUP_META, GROUP_ORDER, TASK_TYPE_LABEL, adminCard, isTaskStale, timeAgo } from '../../components/admin/staffAdminConfig'
import { useTaskActions } from '../../components/admin/useTaskActions'
import { RejectReviewDialog } from '../../components/staff/common/RejectReviewDialog'
import { CANCEL_REASONS } from '../../components/staff/auction/monitorConfig'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService } from '../../services/adminStaffService'
import { interventionService } from '../../services/interventionService'
import type { AdminTask } from '../../types/adminStaff'
import type { CancelEscalation, InterventionSummary } from '../../types/intervention'
import { formatDong, pad2 } from '../../utils/format'

const MIN_REASON = 20
const reasonLabel = (code: CancelEscalation['reason_code']) => CANCEL_REASONS.find((r) => r.value === code)?.label ?? code
const fileSize = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.round(bytes / 1000)} KB`)

function Kpi({ label, value, icon, note, tone }: { label: string; value: string | undefined; icon: string; note: string; tone: 'coral' | 'cyan' | 'plain' }) {
  const noteCls = tone === 'coral' ? 'text-luna-danger' : tone === 'cyan' ? 'text-luna-primary' : 'text-luna-body'
  const line = tone === 'coral' ? 'from-luna-danger/70' : 'from-luna-primary/70'
  return (
    <div className={`${adminCard} relative flex flex-col gap-4 overflow-hidden p-5`}>
      <span aria-hidden className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${line} via-transparent to-transparent`} />
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-luna-text">{label}</p>
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-luna-card text-luna-text">
          <Icon name={icon} className="text-xl" />
        </span>
      </div>
      <div className="flex items-end justify-between gap-3">
        {value === undefined ? (
          <span className="h-10 w-16 animate-pulse rounded-md bg-white/5" />
        ) : (
          <p className={`text-[2.5rem] font-bold leading-none tabular-nums ${tone === 'cyan' ? 'text-luna-primary' : 'text-luna-text'}`}>{value}</p>
        )}
        <p className={`flex items-center gap-1.5 text-sm font-semibold ${noteCls}`}>
          {tone !== 'plain' && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
          {note}
        </p>
      </div>
    </div>
  )
}

function EscalationCard({ item, selected, now, onSelect }: { item: CancelEscalation; selected: boolean; now: number; onSelect: () => void }) {
  return (
    <article className={`${adminCard} relative overflow-hidden transition ${selected ? 'border-luna-primary/40' : 'hover:border-white/15'}`}>
      {selected && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-luna-primary" />}
      <button type="button" onClick={onSelect} aria-pressed={selected} className="flex w-full flex-col gap-4 p-5 text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-luna-muted">{reasonLabel(item.reason_code)}</p>
            <h3 className="mt-1 text-lg font-bold leading-snug text-luna-text">{item.product_name}</h3>
          </div>
          <span className="shrink-0 rounded-md border border-white/10 bg-luna-card px-2 py-1 font-mono text-xs text-luna-primary">Chờ Admin duyệt</span>
        </div>
        <p className="flex items-center gap-2 text-sm text-luna-body">
          <Icon name="person" className="text-base text-luna-muted" />
          {item.requested_by.full_name}
          {item.requested_by.position && <span className="text-luna-muted">· {item.requested_by.position}</span>}
        </p>
        <p className="rounded-lg bg-luna-bg px-3 py-2.5 text-sm leading-6 text-luna-text">
          <span className="line-clamp-2">Lý do: {item.reason_detail}</span>
        </p>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-luna-muted">Tài liệu bằng chứng kèm theo ({item.evidence.length})</p>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {item.evidence.map((f) => (
              <li key={f.name} className="overflow-hidden rounded-lg border border-white/5 bg-luna-bg">
                {f.type === 'IMAGE' ? (
                  <img src={f.url} alt={f.name} className="aspect-[16/10] w-full object-cover" />
                ) : (
                  <span className="grid aspect-[16/10] place-items-center text-luna-muted">
                    <Icon name="picture_as_pdf" className="text-3xl" />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center justify-between gap-3 font-mono text-xs">
          <span className="flex items-center gap-1.5 text-luna-muted">
            <Icon name="history" className="text-sm!" />
            {timeAgo(item.requested_at, now)}
          </span>
          <span className={selected ? 'flex items-center gap-1 font-semibold text-luna-primary' : 'text-luna-muted'}>
            {selected ? (
              <>
                Đang chọn hồ sơ <Icon name="arrow_forward" className="text-sm!" />
              </>
            ) : (
              'Nhấp để xem hồ sơ'
            )}
          </span>
        </div>
      </button>
    </article>
  )
}

function Stat({ label, value, note, tone = 'plain' }: { label: string; value: ReactNode; note: string; tone?: 'plain' | 'cyan' | 'coral' }) {
  const cls = tone === 'cyan' ? 'text-luna-primary' : tone === 'coral' ? 'text-luna-danger' : 'text-luna-text'
  return (
    <div>
      <dt className="text-sm text-luna-body">{label}</dt>
      <dd className={`mt-1 text-xl font-bold ${cls}`}>{value}</dd>
      <dd className="mt-1 font-mono text-xs leading-5 text-luna-muted">{note}</dd>
    </div>
  )
}

/** Bước 2/2: nhập OTP để huỷ phiên */
function ConfirmCancelDialog({
  item,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  item: CancelEscalation
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (otp: string) => void
}) {
  const [otp, setOtp] = useState('')
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{6}$/.test(otp)) return setMissing(true)
    onConfirm(otp)
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-cancel-title"
        onSubmit={submit}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-luna-danger/30 bg-luna-surface p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-luna-danger">Bước 2/2 · Không thể hoàn tác</p>
        <h2 id="confirm-cancel-title" className="mt-1 text-xl font-bold text-luna-text">Huỷ toàn bộ phiên</h2>
        <p className="mt-2 text-sm leading-6 text-luna-body">
          <b className="text-luna-text">{item.product_name}</b>. Hoàn {formatDong(item.deposit_refund_total)} tiền cọc cho {item.bidder_count} người tham gia và ghi audit
          bất biến.
        </p>
        <label htmlFor="cancel-otp" className="mt-5 block text-xs font-bold text-luna-text">
          Mã OTP xác thực Admin <span className="text-luna-danger">*</span>
        </label>
        <input
          id="cancel-otp"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={otp}
          aria-invalid={missing || undefined}
          onChange={(e) => {
            setOtp(e.target.value.replace(/\D/g, ''))
            setMissing(false)
          }}
          placeholder="••••••"
          className={`mt-2 h-12 w-full rounded-lg border bg-luna-bg px-4 text-center font-mono text-xl tracking-[0.5em] text-luna-text focus:outline-none ${
            missing ? 'border-luna-danger' : 'border-luna-line focus:border-luna-primary'
          }`}
        />
        {(missing || error) && (
          <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-luna-danger">
            <Icon name="error" className="text-base" />
            {missing ? 'Nhập đủ 6 chữ số OTP.' : error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-semibold text-luna-text hover:text-luna-primary disabled:opacity-50">
            Quay lại
          </button>
          <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-luna-danger px-4 text-sm font-bold text-luna-on-primary transition hover:bg-luna-danger/90 disabled:opacity-60">
            {busy ? 'Đang huỷ…' : 'Huỷ phiên'}
          </button>
        </div>
      </form>
    </div>
  )
}

function DecisionPanel({ item, onDone }: { item: CancelEscalation; onDone: (message: string) => void }) {
  const [reason, setReason] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<{ reason?: string; file?: string }>({})
  const [step, setStep] = useState<'idle' | 'confirm' | 'reject'>('idle')
  const [busy, setBusy] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  function stepOne() {
    const next: typeof errors = {}
    if (reason.trim().length < MIN_REASON) next.reason = `Lý do tối thiểu ${MIN_REASON} ký tự để lưu audit.`
    if (!file) next.file = 'Đính kèm văn bản / chứng từ pháp lý đối chiếu.'
    setErrors(next)
    if (Object.keys(next).length === 0) {
      setApiError(null)
      setStep('confirm')
    }
  }

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true)
    setApiError(null)
    try {
      await action()
      setStep('idle')
      onDone(message)
    } catch (cause) {
      setApiError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="decision-title" className={`${adminCard} flex flex-col gap-5 p-6 sm:p-7`}>
      <div className="flex flex-col gap-3 border-b border-white/5 pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-luna-primary">Quyết định can thiệp cấp cao</p>
          <h2 id="decision-title" className="mt-1 text-2xl font-bold leading-snug text-luna-text">
            Hồ sơ đề nghị huỷ phiên: {item.product_name}
          </h2>
        </div>
        {item.auction_frozen && (
          <span className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-luna-danger-fill px-3 py-1.5 text-sm font-semibold text-luna-danger">
            <span aria-hidden className="size-1.5 rounded-full bg-luna-danger" />
            Đang tạm dừng khẩn cấp
          </span>
        )}
      </div>

      <dl className="grid gap-5 rounded-xl bg-luna-bg p-5 sm:grid-cols-3">
        <Stat label="Tiền cọc cần hoàn trả" value={formatDong(item.deposit_refund_total)} note="Hoàn 100% tự động" tone="cyan" />
        <Stat label="Người tham gia cần báo" value={`${pad2(item.bidder_count)} người đặt giá`} note="Thông báo khi phiên bị huỷ" />
        <Stat label="Trạng thái phiên" value={item.auction_frozen ? 'Tạm dừng' : 'Đang chạy'} note={item.auction_frozen ? 'Chặn đặt giá toàn hệ thống' : 'Chưa chặn đặt giá'} tone="coral" />
      </dl>

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-luna-muted">Lý do từ nhóm Đấu giá</p>
        <p className="mt-1.5 text-sm leading-6 text-luna-text">{item.reason_detail}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {item.evidence.map((f) => (
            <li key={f.name}>
              <a
                href={f.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-luna-card px-2 py-1 text-xs text-luna-text hover:border-luna-primary/40 hover:text-luna-primary"
              >
                <Icon name={f.type === 'PDF' ? 'picture_as_pdf' : 'image'} className="text-sm!" />
                {f.name}
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label htmlFor="admin-reason" className="text-sm font-semibold text-luna-text">
            Lý do huỷ phiên của Quản trị viên <span className="text-luna-danger">*</span>
          </label>
          <span className="font-mono text-xs text-luna-muted">Bắt buộc lưu vết audit bất biến</span>
        </div>
        <textarea
          id="admin-reason"
          rows={4}
          maxLength={1000}
          value={reason}
          aria-invalid={Boolean(errors.reason) || undefined}
          onChange={(e) => {
            setReason(e.target.value)
            if (errors.reason && e.target.value.trim().length >= MIN_REASON) setErrors((x) => ({ ...x, reason: undefined }))
          }}
          placeholder="Ví dụ: Xác nhận vi phạm điều khoản 4 Điều lệ Đấu giá Luna Cyana. Huỷ phiên toàn bộ và hoàn trả 100% tiền đặt cọc cho các bên tham gia hợp lệ."
          className={`mt-2 w-full resize-y rounded-lg border bg-luna-bg px-4 py-3 text-sm leading-6 text-luna-text placeholder:text-luna-muted focus:outline-none ${
            errors.reason ? 'border-luna-danger' : 'border-luna-line focus:border-luna-primary'
          }`}
        />
        {errors.reason && <p className="mt-1.5 text-sm text-luna-danger">{errors.reason}</p>}
      </div>

      <div>
        <p className="text-sm font-semibold text-luna-text">
          Văn bản / chứng từ pháp lý đối chiếu <span className="text-luna-danger">*</span>
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/*"
          className="sr-only"
          aria-label="Chọn văn bản pháp lý"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null)
            setErrors((x) => ({ ...x, file: undefined }))
          }}
        />
        {file ? (
          <div className="mt-2 flex items-center gap-3 rounded-xl border border-white/10 bg-luna-bg p-3">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-luna-card text-luna-primary">
              <Icon name="picture_as_pdf" className="text-xl" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-luna-text">{file.name}</p>
              <p className="font-mono text-xs text-luna-muted">{fileSize(file.size)}</p>
            </div>
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Đổi tệp" title="Đổi tệp" className="grid size-9 place-items-center rounded-lg text-luna-body hover:bg-white/5 hover:text-luna-primary">
              <Icon name="sync" className="text-xl" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-5 text-sm font-semibold transition ${
              errors.file ? 'border-luna-danger text-luna-danger' : 'border-white/15 text-luna-body hover:border-luna-primary/50 hover:text-luna-primary'
            }`}
          >
            <Icon name="upload_file" className="text-xl" />
            Chọn tệp PDF hoặc ảnh
          </button>
        )}
        {errors.file && <p className="mt-1.5 text-sm text-luna-danger">{errors.file}</p>}
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-luna-primary/20 bg-luna-primary/[0.04] p-4">
        <Icon name="warning" className="text-xl text-luna-primary" />
        <div>
          <p className="text-sm font-semibold text-luna-primary">Lưu ý quy chế toàn vẹn hệ thống</p>
          <p className="mt-1 text-sm leading-6 text-luna-body">
            Chỉ huỷ toàn bộ phiên theo điều kiện vi phạm quy định sàn. Hệ thống không hỗ trợ huỷ hoặc can thiệp từng lượt đặt giá riêng lẻ để bảo đảm tính
            toàn vẹn của sổ lệnh.
          </p>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t border-white/5 pt-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => {
            setApiError(null)
            setStep('reject')
          }}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
        >
          <Icon name="undo" className="text-lg" />
          Từ chối đề nghị huỷ
        </button>
        <button type="button" onClick={stepOne} className="nx-gold inline-flex min-h-11 items-center justify-center gap-2 px-5">
          <Icon name="gavel" className="text-lg" />
          Xác nhận huỷ phiên (Bước 1/2)
        </button>
      </div>

      {step === 'confirm' && (
        <ConfirmCancelDialog
          item={item}
          busy={busy}
          error={apiError}
          onCancel={() => setStep('idle')}
          onConfirm={(otp) =>
            void run(
              () => interventionService.approveCancelEscalation(item.escalation_id, { reason: reason.trim(), legal_document: file!.name, otp }),
              `Đã huỷ phiên "${item.product_name}" và hoàn ${formatDong(item.deposit_refund_total)} tiền cọc.`,
            )
          }
        />
      )}
      {step === 'reject' && (
        <RejectReviewDialog
          busy={busy}
          error={apiError}
          onCancel={() => setStep('idle')}
          onConfirm={(why) => void run(() => interventionService.rejectCancelEscalation(item.escalation_id, why), `Đã từ chối đề nghị huỷ "${item.product_name}".`)}
          title="Từ chối đề nghị huỷ phiên"
          description="Phiên vẫn ở trạng thái tạm dừng. Nhóm Đấu giá nhận phản hồi và quyết định mở lại phiên."
          label="Phản hồi cho nhóm Đấu giá"
          placeholder="Ví dụ: Bằng chứng chưa đủ để xác định shill-bidding; cần bổ sung đối chiếu thiết bị…"
          requiredMessage="Vui lòng nhập lý do từ chối."
          submitLabel="Từ chối đề nghị"
        />
      )}
    </section>
  )
}

function StaleTasks({ tasks, now, onReassign, onRevoke }: { tasks: AdminTask[] | null; now: number; onReassign: (t: AdminTask) => void; onRevoke: (t: AdminTask) => void }) {
  if (!tasks) return <div className={`${adminCard} h-64 animate-pulse`} />
  if (tasks.length === 0) {
    return (
      <p className={`${adminCard} flex flex-col items-center gap-2 py-16 text-center text-sm text-luna-muted`}>
        <Icon name="task_alt" className="text-3xl text-luna-primary" />
        Không có task nào giữ quá hạn.
      </p>
    )
  }
  return (
    <section className={`${adminCard} p-6 sm:p-8`}>
      <h2 className="text-lg font-bold text-luna-text">Task giữ lease quá hạn</h2>
      <p className="mt-1 text-sm text-luna-muted">Task REVIEW hết lease 2 giờ, hoặc task ở hàng không có lease đã giữ quá 2 giờ. Thu hồi để trả về hàng đợi, hoặc giao cho người cùng nhóm.</p>
      <ul className="mt-5 flex flex-col border-t border-white/5">
        {tasks.map((t) => (
          <li key={t.task_id} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-b-0 md:flex-row md:items-center md:gap-5">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 text-base font-medium text-luna-text">{t.title}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-luna-muted">
                <span className="inline-flex items-center gap-1 text-luna-body">
                  <Icon name={GROUP_META[t.queue].icon} className="text-sm! text-luna-primary" />
                  {GROUP_META[t.queue].label}
                </span>
                · {TASK_TYPE_LABEL[t.task_type]}
              </p>
            </div>
            <div className="text-sm md:w-44 md:shrink-0">
              <p className="font-medium text-luna-text">{t.assignee?.user_name}</p>
              <p className="text-luna-muted">Nhận {timeAgo(t.claimed_at, now)}</p>
            </div>
            <div className="md:w-32 md:shrink-0">
              <TaskStatusPill task={t} now={now} />
            </div>
            <div className="flex gap-2 md:w-52 md:shrink-0 md:justify-end">
              <button
                type="button"
                onClick={() => onRevoke(t)}
                className="inline-flex min-h-10 items-center rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-danger/50 hover:text-luna-danger"
              >
                Thu hồi
              </button>
              <button type="button" onClick={() => onReassign(t)} className="nx-gold inline-flex min-h-10 items-center px-4">
                Giao lại
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Can thiệp ngoại lệ: duyệt đề nghị huỷ phiên do nhóm AUCTION leo thang, giải phóng task bị treo. */
export function AdminInterventionsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'tasks' ? 'tasks' : 'cancellations'
  const [summary, setSummary] = useState<InterventionSummary | null>(null)
  const [items, setItems] = useState<CancelEscalation[] | null>(null)
  const [tasks, setTasks] = useState<AdminTask[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const now = useNow(30_000)
  const clearNotice = () => setNotice(null)
  const done = (message: string) => {
    setNotice(message)
    setTick((t) => t + 1)
  }
  const { openReassign, openRevoke, dialog } = useTaskActions(done)

  useEffect(() => {
    let active = true
    Promise.all([
      interventionService.getInterventionSummary(),
      interventionService.listCancelEscalations('PENDING'),
      Promise.all(GROUP_ORDER.map((queue) => adminStaffService.listTasks({ queue, status: 'IN_PROGRESS', size: 50 }))),
    ])
      .then(([s, list, pages]) => {
        if (!active) return
        setSummary(s)
        setItems(list.data)
        setTasks(pages.flatMap((p) => p.data))
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  const stale = tasks?.filter((t) => isTaskStale(t, now)) ?? null
  const selected = items?.find((i) => i.escalation_id === selectedId) ?? items?.[0]
  const tabBtn = (active: boolean) =>
    `inline-flex min-h-11 items-center gap-3 rounded-lg px-4 text-sm font-semibold transition ${active ? 'bg-luna-card text-luna-text' : 'text-luna-body hover:text-luna-text'}`

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="bm-ui-title flex flex-wrap items-center gap-3 text-[2rem] text-luna-text sm:text-[2.5rem]">
            Can thiệp ngoại lệ
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-luna-card px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-[0.1em] text-luna-primary">
              <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Cấp quản trị viên
            </span>
          </h1>
          <p className="mt-1 max-w-3xl text-base text-luna-body">
            Xử lý các ngoại lệ vượt thẩm quyền của Staff: thu hồi task bị treo và huỷ phiên vi phạm có kiểm toán. Không can thiệp thủ công trạng thái đơn hàng
            và thanh toán.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-lg border border-white/10 bg-luna-surface px-3 py-2 font-mono text-xs text-luna-body lg:self-auto">
          <Icon name="verified_user" className="text-base text-luna-primary" />
          Mọi thao tác được ghi audit
        </span>
      </header>

      <section aria-label="Tổng quan can thiệp" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Phiên leo thang chờ xử lý" icon="error" value={summary ? pad2(summary.pending_cancellations) : undefined} note="Cần duyệt huỷ" tone="coral" />
        <Kpi label="Task giữ lease quá hạn" icon="schedule" value={stale ? pad2(stale.length) : undefined} note="Nghẽn hàng đợi" tone="coral" />
        <Kpi label="Đã can thiệp trong tháng" icon="check_circle" value={summary ? String(summary.interventions_this_month) : undefined} note="Đủ lý do & audit" tone="plain" />
        <Kpi label="Kiểm toán bắt buộc" icon="shield" value="100%" note="Ghi log bất biến" tone="cyan" />
      </section>

      <Notice message={notice} onClose={clearNotice} />
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <div role="tablist" aria-label="Loại can thiệp" className={`${adminCard} flex flex-wrap gap-1 self-start p-1`}>
        <button type="button" role="tab" aria-selected={tab === 'cancellations'} onClick={() => setParams({})} className={tabBtn(tab === 'cancellations')}>
          <Icon name="gavel" className="text-lg" />
          Huỷ phiên vượt quyền
          <span className="rounded bg-luna-bg px-2 py-0.5 font-mono text-xs text-luna-primary">{items ? pad2(items.length) : '…'} yêu cầu</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'tasks'} onClick={() => setParams({ tab: 'tasks' })} className={tabBtn(tab === 'tasks')}>
          <Icon name="published_with_changes" className="text-lg" />
          Chuyển giao / giải phóng task
          <span className="rounded bg-luna-bg px-2 py-0.5 font-mono text-xs text-luna-danger">{stale ? pad2(stale.length) : '…'} task quá hạn</span>
        </button>
      </div>

      {tab === 'tasks' ? (
        <StaleTasks tasks={stale} now={now} onReassign={openReassign} onRevoke={openRevoke} />
      ) : !items ? (
        <div className={`${adminCard} h-96 animate-pulse`} />
      ) : items.length === 0 ? (
        <p className={`${adminCard} flex flex-col items-center gap-2 py-16 text-center text-sm text-luna-muted`}>
          <Icon name="task_alt" className="text-3xl text-luna-primary" />
          Không có đề nghị huỷ phiên nào chờ duyệt.
        </p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
          <section aria-labelledby="escalation-list-title" className="flex flex-col gap-4">
            <h2 id="escalation-list-title" className="flex items-center justify-between gap-3 text-sm font-bold uppercase tracking-[0.08em] text-luna-text">
              Danh sách phiên leo thang
              <span className="font-mono text-xs font-normal normal-case tracking-normal text-luna-muted">
                Hiển thị {items.length} / {summary?.pending_cancellations ?? items.length}
              </span>
            </h2>
            {items.map((item) => (
              <EscalationCard key={item.escalation_id} item={item} now={now} selected={item.escalation_id === selected?.escalation_id} onSelect={() => setSelectedId(item.escalation_id)} />
            ))}
          </section>
          {selected && <DecisionPanel key={selected.escalation_id} item={selected} onDone={done} />}
        </div>
      )}

      {dialog}
    </div>
  )
}
