import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { useAuth } from '../../state/authStore'
import { ApiError, getErrorMessage } from '../../services/apiError'
import { staffV08Service } from '../../services/staffV08Service'
import type { StaffTask, TaskScope } from '../../services/api/staffV08Api'
import { formatViDateTime } from '../../utils/format'
import { taskLink, TASK_TYPE_LABEL } from '../../utils/staffTaskLinks'
import { useNow } from '../../hooks/useNow'
import { sameUser } from '../../utils/sameUser'

const QUEUE_LABEL: Record<string, string> = { AUCTION: 'Đấu giá', OPERATIONS: 'Kho & vận hành', SUPPORT: 'Chăm sóc khách hàng', FINANCE: 'Tài chính' }
// Staff chỉ thấy task chưa ai nhận và task của mình; Admin phân chia task nên không cần xem task đồng nghiệp đang giữ
const SCOPES: { key: TaskScope; label: string }[] = [
  { key: 'UNCLAIMED', label: 'Chưa ai nhận' },
  { key: 'MINE', label: 'Của tôi' },
]
const card = 'rounded-2xl border border-white/5 bg-luna-surface'

/**
 * Hàng đợi task của các nhóm không có lease (v0.8 mục 9.3): AUCTION, OPERATIONS, SUPPORT, FINANCE. Xếp theo hạn SLA gần nhất,
 * mỗi người giữ tối đa 5 task; task 24 giờ không thao tác thì Admin được cảnh báo. Chỉ hiện task chưa ai nhận và task của mình.
 * REVIEW có hàng đợi riêng (có lease 2 giờ).
 */
export function StaffTasksPage() {
  const { user } = useAuth()
  const queues = (user?.staff_groups ?? []).filter((g) => g !== 'REVIEW')
  const [queue, setQueue] = useState<string>(queues[0] ?? '')
  // ?scope=MINE: mở thẳng tab "Của tôi" (sau khi làm xong một task)
  const [params] = useSearchParams()
  const [scope, setScope] = useState<TaskScope>(() => (params.get('scope') === 'MINE' ? 'MINE' : 'UNCLAIMED'))
  const scopeParam = params.get('scope')
  // Được chuyển tới khi đang ở trang này (vd. vừa làm xong task): theo tab trên URL
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ tab với ?scope=
    if (scopeParam === 'MINE') setScope('MINE')
  }, [scopeParam])
  const [rows, setRows] = useState<StaffTask[] | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const now = useNow(60_000)

  useEffect(() => {
    if (!queue) return
    let alive = true
    staffV08Service.listTasks({ queue, scope, size: 100 })
      .then((r) => { if (alive) { setRows(r.data); setError('') } })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [queue, scope, tick])

  const act = async (task: StaffTask, kind: 'claim' | 'release') => {
    setBusyId(task.task_id)
    setError('')
    try {
      if (kind === 'claim') await staffV08Service.claimTask(task.task_id)
      else await staffV08Service.releaseTask(task.task_id)
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED'
        ? 'Bạn đang giữ đủ 5 task. Hoàn thành hoặc trả bớt một task trước khi nhận thêm.'
        : getErrorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  if (queues.length === 0) {
    return <p className="text-sm text-luna-body">Tài khoản chưa thuộc nhóm nào có hàng đợi task (AUCTION, OPERATIONS, SUPPORT, FINANCE).</p>
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text">Hàng đợi task</h1>
        <p className="mt-1 text-sm text-luna-body">Hạn SLA gần nhất lên trước. Mỗi người giữ tối đa 5 task; task để 24 giờ không thao tác sẽ được báo cho Admin.</p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {queues.map((q) => (
          <button key={q} type="button" onClick={() => { setQueue(q); setRows(null) }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${queue === q ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}>
            {QUEUE_LABEL[q] ?? q}
          </button>
        ))}
        <span className="mx-2 h-6 w-px bg-luna-line" aria-hidden />
        {SCOPES.map((s) => (
          <button key={s.key} type="button" onClick={() => { setScope(s.key); setRows(null) }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${scope === s.key ? 'border-luna-primary/60 bg-luna-card text-luna-text' : 'border-transparent text-luna-body hover:text-luna-text'}`}>
            {s.label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-lg border border-luna-danger/40 bg-luna-danger-fill/40 p-3 text-sm text-luna-danger">{error}</p>}
      {!rows && !error && <div className={`${card} h-48 animate-pulse`} />}
      {rows && rows.length === 0 && <p className={`${card} p-6 text-sm text-luna-body`}>Không có task nào ở bộ lọc này.</p>}

      <ul className="flex flex-col gap-2">
        {rows?.map((t) => {
          const mine = !!user && sameUser(t.assignee_id, user.user_id)
          const overdue = !!t.sla_due_at && Date.parse(t.sla_due_at) < now && t.status !== 'DONE'
          const link = taskLink(t)
          return (
            <li key={t.task_id} className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-text">
                  {TASK_TYPE_LABEL[t.task_type] ?? t.task_type}
                  <span className="font-mono text-xs font-normal text-luna-muted">{t.task_id}</span>
                  {overdue && <span className="rounded-full border border-luna-danger/40 px-2 py-0.5 text-[10px] font-bold text-luna-danger">QUÁ SLA</span>}
                </p>
                <p className="mt-0.5 text-xs text-luna-muted">
                  {t.sla_due_at ? `Hạn ${formatViDateTime(t.sla_due_at)}` : 'Không có SLA'} · tạo {formatViDateTime(t.created_at)}
                  {t.status === 'IN_PROGRESS' && mine && ' · bạn đang giữ'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {link && (mine || t.status !== 'IN_PROGRESS') && (
                  <Link to={link} className="inline-flex items-center gap-1 rounded-lg border border-luna-line px-3 py-1.5 text-sm text-luna-text hover:border-luna-primary/60"><Icon name="open_in_new" className="text-base" />Mở</Link>
                )}
                {t.status === 'OPEN' && (
                  <button type="button" disabled={busyId === t.task_id} onClick={() => void act(t, 'claim')} className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">Nhận</button>
                )}
                {t.status === 'IN_PROGRESS' && mine && (
                  <button type="button" disabled={busyId === t.task_id} onClick={() => void act(t, 'release')} className="rounded-lg border border-luna-line px-3 py-1.5 text-sm text-luna-body hover:text-luna-text disabled:opacity-50">Trả lại</button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
