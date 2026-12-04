import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { staffV08Service } from '../../../services/staffV08Service'
import type { StaffTask } from '../../../services/api/staffV08Api'
import { useAuth } from '../../../state/authStore'
import { formatViDateTime } from '../../../utils/format'
import { heldByColleague, sameUser } from '../../../utils/sameUser'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const card = 'rounded-2xl border border-white/5 bg-luna-surface'
const orderId = (t: StaffTask) => `ORD-${String(t.ref_id).padStart(3, '0')}`

/**
 * Seller huỷ đơn Mua trên sàn sau 24 giờ và báo bất khả kháng (v0.8 mục 4.3): đơn đã huỷ và hoàn tiền cho người mua, Support xác minh
 * lý do: miễn trừ (không trừ điểm) hoặc áp dụng mức trừ điểm. Phải giữ task ORDER_CANCEL_REVIEW.
 */
export function StaffOrderCancellationsPage() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState<StaffTask[] | null>(null)
  // Ẩn task đồng nghiệp đang giữ
  const visible = tasks?.filter((t) => !heldByColleague(t, user?.user_id)) ?? null
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    staffV08Service.listTasks({ queue: 'SUPPORT', scope: 'ALL', size: 100 })
      .then((r) => { if (alive) setTasks(r.data.filter((t) => t.task_type === 'ORDER_CANCEL_REVIEW' && ['OPEN', 'IN_PROGRESS'].includes(t.status))) })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [tick])

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key)
    setError('')
    setNotice('')
    try {
      await fn()
      setNotice(done)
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
        <h1 className="bm-ui-title text-[2rem] text-luna-text">Huỷ đơn bất khả kháng</h1>
        <p className="mt-1 text-sm text-luna-body">Người bán huỷ đơn sau 24 giờ và báo lý do bất khả kháng. Xác minh rồi miễn trừ hoặc áp dụng trừ điểm.</p>
      </header>
      {notice && <p role="status" className="text-sm text-luna-success">{notice}</p>}
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!visible ? <div className={`${card} h-40 animate-pulse`} /> : visible.length === 0 ? <p className={`${card} p-6 text-sm text-luna-muted`}>Không có đơn nào chờ xác minh.</p> : (
        <ul className="flex flex-col gap-2">
          {visible.map((t) => {
            const held = t.status === 'IN_PROGRESS' && !!user && sameUser(t.assignee_id, user.user_id)
            const oid = orderId(t)
            const note = notes[t.task_id] ?? ''
            return (
              <li key={t.task_id} className={`${card} flex flex-col gap-3 p-4 text-sm`}>
                <p className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold text-luna-text">Đơn {oid} <span className="font-mono text-xs font-normal text-luna-muted">{t.task_id}</span></span>
                  <span className="text-xs text-luna-muted">Hạn {t.sla_due_at ? formatViDateTime(t.sla_due_at) : '—'}</span>
                </p>
                {held ? (
                  <div className="flex flex-col gap-2">
                    <textarea aria-label="Ghi chú xác minh" rows={2} placeholder="Kết quả xác minh (bắt buộc)" value={note} onChange={(e) => setNotes((n) => ({ ...n, [t.task_id]: e.target.value }))}
                      className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
                    <div className="flex gap-2">
                      <button type="button" disabled={busy === t.task_id || !note.trim()} onClick={() => void run(t.task_id, () => staffV08Service.decideOrderCancellation(oid, true, note.trim()).then((x) => { backToMyTasks(`Đã miễn trừ điểm cho người bán của ${oid}.`); return x }), `Đã miễn trừ điểm cho người bán của ${oid}.`)} className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">Bất khả kháng: miễn trừ</button>
                      <button type="button" disabled={busy === t.task_id || !note.trim()} onClick={() => void run(t.task_id, () => staffV08Service.decideOrderCancellation(oid, false, note.trim()).then((x) => { backToMyTasks(`Đã áp dụng trừ điểm cho người bán của ${oid}.`); return x }), `Đã áp dụng trừ điểm cho người bán của ${oid}.`)} className="rounded-lg border border-luna-danger/50 px-3 py-1.5 text-sm text-luna-danger disabled:opacity-50">Không hợp lệ: trừ điểm</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" disabled={busy === t.task_id} onClick={() => void run(t.task_id, () => staffV08Service.claimTask(t.task_id), 'Đã nhận task.')} className="nx-gold inline-flex min-h-9 w-fit items-center px-3 text-sm disabled:opacity-50">Nhận task</button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Link to="/staff/tasks" className="text-sm text-luna-primary underline">Về hàng đợi task</Link>
    </div>
  )
}
