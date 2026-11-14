// Thành phần dùng chung của khu Admin quản lý 5 nhóm Staff (BLUEMOON).
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from '../common/Icon'
import type { AdminStaff, AdminTask, AuditAction } from '../../types/adminStaff'
import type { StaffGroupCode } from '../../types/user'
import { AUDIT_ACTION, GROUP_META, GROUP_ORDER, TASK_TYPE_LABEL, TONE, adminPill, adminTag, initials, isTaskStale, staffName } from './staffAdminConfig'
import type { Tone } from './staffAdminConfig'

export function AuditActionPill({ action }: { action: AuditAction }) {
  const meta = AUDIT_ACTION[action] ?? { label: action, tone: 'plain' as Tone }
  return <span className={`${adminPill} whitespace-nowrap ${TONE[meta.tone]}`}>{meta.label}</span>
}

export function GroupChip({ group }: { group: StaffGroupCode }) {
  const meta = GROUP_META[group]
  return (
    <span className={`${adminTag} gap-1.5 border-white/10 bg-[#0a2537] font-sans text-stone-200`}>
      <Icon name={meta.icon} className="text-sm! text-amber-300" />
      {meta.label}
    </span>
  )
}

export function TaskStatusPill({ task, now }: { task: AdminTask; now: number }) {
  if (task.status === 'OPEN') return <span className={`${adminPill} ${TONE.plain}`}>Đang chờ nhận</span>
  if (isTaskStale(task, now)) {
    return (
      <span className={`${adminPill} ${TONE.coral}`}>
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
        {task.lease_expires_at ? 'Hết hạn giữ' : 'Giữ quá lâu'}
      </span>
    )
  }
  return (
    <span className={`${adminPill} ${TONE.cyan}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      Đang xử lý
    </span>
  )
}

export function Avatar({ name, locked = false }: { name: string; locked?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold ${
        locked ? 'bg-stone-700 text-stone-300' : 'bg-amber-300 text-amber-950'
      }`}
    >
      {initials(name)}
    </span>
  )
}

/** Khung popup chung: bấm nền hoặc Esc để đóng khi không bận */
function DialogShell({
  titleId,
  busy,
  onCancel,
  onSubmit,
  children,
}: {
  titleId: string
  busy: boolean
  onCancel: () => void
  onSubmit: (e: FormEvent) => void
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={onSubmit}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-amber-300/10 bg-[#061b2a] p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        {children}
      </form>
    </div>
  )
}

function DialogActions({ busy, submitLabel, onCancel, danger = false }: { busy: boolean; submitLabel: string; onCancel: () => void; danger?: boolean }) {
  return (
    <div className="mt-6 flex justify-end gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={busy}
        className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-semibold text-stone-200 transition hover:border-amber-300/40 hover:text-amber-300 disabled:opacity-50"
      >
        Huỷ
      </button>
      <button
        type="submit"
        disabled={busy}
        className={
          danger
            ? 'min-h-10 rounded-lg bg-red-400 px-4 text-sm font-bold text-red-950 transition hover:bg-red-300 disabled:opacity-60'
            : 'nx-gold min-h-10 px-4 disabled:opacity-60'
        }
      >
        {busy ? 'Đang xử lý…' : submitLabel}
      </button>
    </div>
  )
}

const fieldCls =
  'mt-2 w-full rounded-lg border bg-[#03111c] px-4 py-3 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none [color-scheme:dark]'

function ReasonField({ value, onChange, invalid, placeholder }: { value: string; onChange: (v: string) => void; invalid: boolean; placeholder: string }) {
  return (
    <>
      <label htmlFor="task-reason" className="mt-5 block text-xs font-bold text-stone-100">
        Lý do <span className="text-red-400">*</span>
      </label>
      <textarea
        id="task-reason"
        rows={3}
        maxLength={500}
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${fieldCls} resize-y leading-6 ${invalid ? 'border-red-400' : 'border-stone-700 focus:border-amber-300'}`}
      />
    </>
  )
}

function DialogError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-red-300">
      <Icon name="error" className="text-base" />
      {message}
    </p>
  )
}

/** Giao task cho một Staff đang hoạt động thuộc đúng nhóm của hàng đợi */
export function ReassignDialog({
  task,
  candidates,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  task: AdminTask
  candidates: AdminStaff[] | null
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (assigneeId: string, reason: string) => void
}) {
  const options = (candidates ?? []).filter((s) => !s.is_locked && s.user_id !== task.assignee?.user_id)
  const [assignee, setAssignee] = useState('')
  const [reason, setReason] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!assignee) return setLocalError('Chọn nhân viên nhận task.')
    if (!reason.trim()) return setLocalError('Vui lòng nhập lý do giao lại.')
    setLocalError(null)
    onConfirm(assignee, reason.trim())
  }

  return (
    <DialogShell titleId="reassign-title" busy={busy} onCancel={onCancel} onSubmit={submit}>
      <h2 id="reassign-title" className="text-xl font-bold text-stone-50">Giao lại task</h2>
      <p className="mt-1.5 text-sm leading-6 text-stone-400">
        <span className="font-semibold text-stone-200">{task.title}</span> · {TASK_TYPE_LABEL[task.task_type]}. Chỉ giao được cho nhân viên nhóm{' '}
        {GROUP_META[task.queue].label}.{task.queue === 'REVIEW' && ' Người nhận có 2 giờ giữ task kể từ lúc giao.'}
      </p>

      <label htmlFor="reassign-staff" className="mt-5 block text-xs font-bold text-stone-100">
        Nhân viên nhận <span className="text-red-400">*</span>
      </label>
      <select
        id="reassign-staff"
        value={assignee}
        disabled={!candidates}
        onChange={(e) => setAssignee(e.target.value)}
        className={`${fieldCls} border-stone-700 focus:border-amber-300`}
      >
        <option value="">{candidates ? (options.length ? 'Chọn nhân viên…' : 'Không còn nhân viên khả dụng') : 'Đang tải…'}</option>
        {options.map((s) => (
          <option key={s.user_id} value={s.user_id}>
            {staffName(s)} ({s.user_mail})
          </option>
        ))}
      </select>

      <ReasonField value={reason} onChange={setReason} invalid={localError === 'Vui lòng nhập lý do giao lại.'} placeholder="Ví dụ: Cân tải, nhân viên đang giữ task nghỉ phép…" />
      <DialogError message={localError ?? error} />
      <DialogActions busy={busy} submitLabel="Giao task" onCancel={onCancel} />
    </DialogShell>
  )
}

/** Thu hồi task đang xử lý về hàng đợi để người khác nhận */
export function RevokeDialog({
  task,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  task: AdminTask
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!reason.trim()) return setMissing(true)
    onConfirm(reason.trim())
  }
  return (
    <DialogShell titleId="revoke-title" busy={busy} onCancel={onCancel} onSubmit={submit}>
      <h2 id="revoke-title" className="text-xl font-bold text-stone-50">Thu hồi task</h2>
      <p className="mt-1.5 text-sm leading-6 text-stone-400">
        <span className="font-semibold text-stone-200">{task.title}</span> sẽ quay về hàng đợi {GROUP_META[task.queue].label}
        {task.assignee && <> và {task.assignee.user_name} không thao tác tiếp được</>}.
      </p>
      <ReasonField
        value={reason}
        onChange={(v) => {
          setReason(v)
          if (v.trim()) setMissing(false)
        }}
        invalid={missing}
        placeholder="Ví dụ: Nhân viên nghỉ phép, task bị treo quá lâu…"
      />
      <DialogError message={missing ? 'Vui lòng nhập lý do thu hồi.' : error} />
      <DialogActions busy={busy} submitLabel="Thu hồi" onCancel={onCancel} danger />
    </DialogShell>
  )
}

/** Thay toàn bộ nhóm của một Staff; cảnh báo task đang giữ ở nhóm bị bỏ sẽ bị thu hồi */
export function StaffGroupsDialog({
  person,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  person: AdminStaff
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (groups: StaffGroupCode[]) => void
}) {
  const [groups, setGroups] = useState<StaffGroupCode[]>(person.staff_groups)
  const [missing, setMissing] = useState(false)
  const removed = person.staff_groups.filter((g) => !groups.includes(g))

  function toggle(group: StaffGroupCode) {
    setMissing(false)
    setGroups((current) => (current.includes(group) ? current.filter((g) => g !== group) : [...current, group]))
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (groups.length === 0) return setMissing(true)
    onConfirm(GROUP_ORDER.filter((g) => groups.includes(g)))
  }

  return (
    <DialogShell titleId="groups-title" busy={busy} onCancel={onCancel} onSubmit={submit}>
      <h2 id="groups-title" className="text-xl font-bold text-stone-50">Đổi nhóm nhân viên</h2>
      <p className="mt-1.5 text-sm leading-6 text-stone-400">
        {staffName(person)} · {person.user_mail}. Quyền mới có hiệu lực khi nhân viên được cấp lại phiên (tối đa 15 phút).
      </p>
      <fieldset className="mt-5 flex flex-col gap-2">
        <legend className="mb-2 text-xs font-bold text-stone-100">
          Nhóm <span className="text-red-400">*</span>
        </legend>
        {GROUP_ORDER.map((group) => {
          const meta = GROUP_META[group]
          const checked = groups.includes(group)
          return (
            <label
              key={group}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition ${
                checked ? 'border-amber-300/40 bg-amber-300/5' : 'border-white/5 bg-[#03111c] hover:border-white/15'
              }`}
            >
              <input type="checkbox" checked={checked} onChange={() => toggle(group)} className="mt-1 size-4 accent-[#74dce5]" />
              <span className="flex flex-col">
                <span className="flex items-center gap-2 text-sm font-semibold text-stone-50">
                  <Icon name={meta.icon} className="text-base text-amber-300" />
                  {meta.label}
                </span>
                <span className="text-xs text-stone-400">{meta.description}</span>
              </span>
            </label>
          )
        })}
      </fieldset>
      {removed.length > 0 && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-red-400/30 bg-red-900/40 px-3 py-2.5 text-sm text-red-300">
          <Icon name="warning" className="text-base" />
          Task đang xử lý ở nhóm {removed.map((g) => GROUP_META[g].label).join(', ')} sẽ được thu hồi về hàng đợi.
        </p>
      )}
      <DialogError message={missing ? 'Chọn ít nhất một nhóm.' : error} />
      <DialogActions busy={busy} submitLabel="Lưu nhóm" onCancel={onCancel} />
    </DialogShell>
  )
}

/** Khoá (bắt buộc lý do, thu hồi task đang giữ) hoặc mở khoá tài khoản Staff */
export function LockStaffDialog({
  person,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  person: AdminStaff
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const locking = !person.is_locked
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (locking && !reason.trim()) return setMissing(true)
    onConfirm(reason.trim())
  }
  return (
    <DialogShell titleId="lock-title" busy={busy} onCancel={onCancel} onSubmit={submit}>
      <h2 id="lock-title" className="text-xl font-bold text-stone-50">{locking ? 'Tạm khoá tài khoản' : 'Mở khoá tài khoản'}</h2>
      <p className="mt-1.5 text-sm leading-6 text-stone-400">
        <span className="font-semibold text-stone-200">{staffName(person)}</span> · {person.user_mail}.{' '}
        {locking
          ? 'Nhân viên sẽ không đăng nhập được và các task đang xử lý được thu hồi ngay về hàng đợi.'
          : 'Nhân viên đăng nhập lại được với các nhóm hiện có.'}
      </p>
      {locking && (
        <ReasonField
          value={reason}
          onChange={(v) => {
            setReason(v)
            if (v.trim()) setMissing(false)
          }}
          invalid={missing}
          placeholder="Ví dụ: Nghỉ việc, nghi ngờ lộ tài khoản…"
        />
      )}
      <DialogError message={missing ? 'Vui lòng nhập lý do khoá.' : error} />
      <DialogActions busy={busy} submitLabel={locking ? 'Tạm khoá' : 'Mở khoá'} onCancel={onCancel} danger={locking} />
    </DialogShell>
  )
}

/** Thông báo ngắn sau thao tác thành công */
export function Notice({ message, onClose }: { message: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!message) return
    const id = window.setTimeout(onClose, 5000)
    return () => window.clearTimeout(id)
  }, [message, onClose])
  if (!message) return null
  return (
    <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-300">
      <span className="flex items-center gap-2">
        <Icon name="check_circle" className="text-base" />
        {message}
      </span>
      <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="text-amber-300/80 hover:text-amber-200">
        <Icon name="close" className="text-base" />
      </button>
    </div>
  )
}
