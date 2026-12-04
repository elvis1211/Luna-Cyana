import { useEffect, useState } from 'react'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { staffV08Service } from '../../../services/staffV08Service'
import type { ReputationAppeal, StaffTask } from '../../../services/api/staffV08Api'
import { useAuth } from '../../../state/authStore'
import { formatViDateTime } from '../../../utils/format'
import { heldByColleague, sameUser } from '../../../utils/sameUser'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const card = 'rounded-2xl border border-white/5 bg-luna-surface'
const idNum = (v: unknown) => Number(String(v ?? '').replace(/\D/g, '')) || -1
const STATUS: Record<string, string> = { PENDING_SUPPORT: 'Chờ Support đề xuất', PENDING_ADMIN: 'Chờ Admin duyệt', APPROVED: 'Đã hoàn điểm', REJECTED: 'Bị từ chối' }

/**
 * Khiếu nại điểm uy tín (v0.8 mục 8.4, BR-REP-03): người dùng gửi trong 7 ngày kể từ khi bị trừ điểm; Support đề xuất chấp nhận
 * hoặc từ chối (phải giữ task REPUTATION_APPEAL), Admin duyệt. Chấp nhận thì ghi một dòng đảo trong sổ điểm.
 */
export function StaffReputationAppealsPage() {
  const { user } = useAuth()
  const [status, setStatus] = useState('PENDING_SUPPORT')
  const [rows, setRows] = useState<ReputationAppeal[] | null>(null)
  const [tasks, setTasks] = useState<StaffTask[]>([])
  const taskOf = (appealId: string) => tasks.find((x) => x.ref_id === idNum(appealId) && ['OPEN', 'IN_PROGRESS'].includes(x.status))
  // Ẩn khiếu nại đồng nghiệp đang giữ task
  const visible = (rows ?? []).filter((a) => !heldByColleague(taskOf(a.appeal_id), user?.user_id))
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([staffV08Service.reputationAppeals(status || undefined), staffV08Service.listTasks({ queue: 'SUPPORT', scope: 'ALL', size: 100 })])
      .then(([r, t]) => { if (alive) { setRows(r.data); setTasks(t.data.filter((x) => x.task_type === 'REPUTATION_APPEAL')) } })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [status, tick])

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key)
    setError('')
    try {
      await fn()
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED' ? 'Bạn đang giữ đủ 5 task.' : getErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text">Khiếu nại điểm uy tín</h1>
        <p className="mt-1 text-sm text-luna-body">Support xem lý do bị trừ điểm và đề xuất; Admin là người duyệt cuối.</p>
      </header>
      <div className="flex flex-wrap gap-2">
        {Object.entries(STATUS).map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setStatus(k); setRows(null) }} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${status === k ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body'}`}>{l}</button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows ? <div className={`${card} h-40 animate-pulse`} /> : visible.length === 0 ? <p className={`${card} p-6 text-sm text-luna-muted`}>Không có khiếu nại nào.</p> : (
        <ul className="flex flex-col gap-3">
          {visible.map((a) => {
            const t = taskOf(a.appeal_id)
            const held = !!t && t.status === 'IN_PROGRESS' && !!user && sameUser(t.assignee_id, user.user_id)
            const note = notes[a.appeal_id] ?? ''
            return (
              <li key={a.appeal_id} className={`${card} flex flex-col gap-3 p-4 text-sm`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span>
                    <span className="block font-semibold text-luna-text">{a.user?.name ?? '—'} ({a.role}) <span className="font-mono text-xs font-normal text-luna-muted">{a.appeal_id}</span></span>
                    <span className="block text-xs text-luna-muted">Điểm hiện tại {a.user?.current_score ?? '—'}{a.user?.is_locked ? ' · đang bị khoá' : ''} · gửi {formatViDateTime(a.created_at)}</span>
                  </span>
                  <span className="rounded-full border border-luna-line px-2.5 py-0.5 text-xs text-luna-text">{STATUS[a.status]}</span>
                </div>
                <p className="rounded-lg bg-luna-bg p-3 text-luna-body"><b className="text-luna-danger">{a.deduction.delta} điểm</b> · {a.deduction.reason} · {formatViDateTime(a.deduction.created_at)}</p>
                <p className="text-luna-text">Lý do khiếu nại: “{a.reason}”</p>
                {a.support && <p className="text-xs text-luna-body">Support đề xuất {a.support.recommendation === 'ACCEPT' ? 'chấp nhận' : 'từ chối'}: {a.support.note}</p>}
                {a.decision && <p className="text-xs text-luna-body">Admin: {a.decision.note ?? '—'}</p>}
                {a.status === 'PENDING_SUPPORT' && (held ? (
                  <div className="flex flex-col gap-2">
                    <textarea aria-label="Ghi chú đề xuất" rows={2} placeholder="Căn cứ đề xuất (bắt buộc)" value={note} onChange={(e) => setNotes((n) => ({ ...n, [a.appeal_id]: e.target.value }))}
                      className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
                    <div className="flex gap-2">
                      <button type="button" disabled={busy === a.appeal_id || !note.trim()} onClick={() => void run(a.appeal_id, () => staffV08Service.proposeAppeal(a.appeal_id, 'ACCEPT', note.trim()).then((x) => { backToMyTasks(`Đã đề xuất chấp nhận khiếu nại ${a.appeal_id}.`); return x }))} className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">Đề xuất chấp nhận</button>
                      <button type="button" disabled={busy === a.appeal_id || !note.trim()} onClick={() => void run(a.appeal_id, () => staffV08Service.proposeAppeal(a.appeal_id, 'REJECT', note.trim()).then((x) => { backToMyTasks(`Đã đề xuất từ chối khiếu nại ${a.appeal_id}.`); return x }))} className="rounded-lg border border-luna-danger/50 px-3 py-1.5 text-sm text-luna-danger disabled:opacity-50">Đề xuất từ chối</button>
                    </div>
                  </div>
                ) : t?.status === 'OPEN' ? (
                  <button type="button" disabled={busy === a.appeal_id} onClick={() => void run(a.appeal_id, () => staffV08Service.claimTask(t.task_id))} className="nx-gold inline-flex min-h-9 w-fit items-center px-3 text-sm disabled:opacity-50">Nhận task</button>
                ) : <p className="text-xs text-luna-muted">Không có task mở</p>)}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
