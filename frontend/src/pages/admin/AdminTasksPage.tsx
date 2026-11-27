import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Pagination } from '../../components/common/Pagination'
import { Notice, TaskStatusPill } from '../../components/admin/staffAdminUi'
import { GROUP_META, GROUP_ORDER, TASK_TYPE_LABEL, isStaffGroup, isTaskStale, timeAgo } from '../../components/admin/staffAdminConfig'
import { useTaskActions } from '../../components/admin/useTaskActions'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService, listAllStaff } from '../../services/adminStaffService'
import type { AdminStaff, AdminTask, AdminTaskList, QueueSummary } from '../../types/adminStaff'
import type { StaffGroupCode } from '../../types/user'
import { formatCount } from '../../utils/format'

const PAGE_SIZE = 10
const POLL_MS = 60_000
/** Mục "Cần điều phối": gom task giữ quá hạn và task chờ nhận lâu nhất của cả 5 hàng đợi */
const ATTENTION = 'ATTENTION'
type View = StaffGroupCode | typeof ATTENTION
type StatusFilter = 'ALL' | 'OPEN' | 'IN_PROGRESS'
const STATUS_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'OPEN', label: 'Đang chờ nhận' },
  { id: 'IN_PROGRESS', label: 'Đang xử lý' },
]

const ghostBtn =
  'inline-flex h-9 items-center rounded-md border border-luna-line px-3 text-sm font-semibold text-luna-text transition-colors hover:border-luna-danger/50 hover:text-luna-danger'

/**
 * Điều phối task: nơi làm việc chính với hàng đợi của 5 nhóm Staff. Admin không nhận task,
 * chỉ giao lại cho nhân viên cùng nhóm hoặc thu hồi task bị treo.
 */
export function AdminTasksPage() {
  const [params, setParams] = useSearchParams()
  const queueParam = params.get('queue')
  const view: View = isStaffGroup(queueParam) ? queueParam : ATTENTION
  const statusParam = params.get('status')
  const status: StatusFilter = statusParam === 'OPEN' || statusParam === 'IN_PROGRESS' ? statusParam : 'ALL'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [data, setData] = useState<AdminTaskList | null>(null)
  const [summary, setSummary] = useState<QueueSummary[] | null>(null)
  const [allTasks, setAllTasks] = useState<AdminTask[] | null>(null)
  const [staff, setStaff] = useState<AdminStaff[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const now = useNow(30_000)
  const reload = useCallback(() => setTick((t) => t + 1), [])
  const clearNotice = useCallback(() => setNotice(null), [])
  const { openReassign, openRevoke, dialog } = useTaskActions((message) => {
    setNotice(message)
    reload()
  })

  // Toàn cảnh 5 hàng đợi: đếm, nhân viên mỗi nhóm, task giữ quá hạn
  useEffect(() => {
    let active = true
    Promise.all([
      adminStaffService.getQueueSummary(),
      Promise.all(GROUP_ORDER.map((queue) => adminStaffService.listTasks({ queue, size: 50 }))),
      listAllStaff(),
    ])
      .then(([counts, pages, members]) => {
        if (!active) return
        setSummary(counts.queues)
        setAllTasks(pages.flatMap((p) => p.data))
        setStaff(members)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  // Danh sách có phân trang của một hàng đợi
  useEffect(() => {
    if (view === ATTENTION) return
    let active = true
    adminStaffService
      .listTasks({ queue: view, status: status === 'ALL' ? undefined : status, page, size: PAGE_SIZE })
      .then((tasks) => active && setData(tasks))
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [view, status, page, tick])

  useEffect(() => {
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [reload])

  function update(next: Record<string, string | undefined>) {
    const sp = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    setParams(sp)
  }

  const staleOf = (g: StaffGroupCode) => allTasks?.filter((t) => t.queue === g && isTaskStale(t, now)).length ?? 0
  const membersOf = (g: StaffGroupCode) => staff?.filter((s) => !s.is_locked && s.staff_groups.includes(g)).length
  // Task giữ quá hạn lên trước, sau đó là task chờ nhận lâu nhất
  const attention = allTasks
    ?.filter((t) => isTaskStale(t, now) || t.status === 'OPEN')
    .sort((a, b) => Number(isTaskStale(b, now)) - Number(isTaskStale(a, now)) || a.created_at.localeCompare(b.created_at))
  const staleTotal = allTasks?.filter((t) => isTaskStale(t, now)).length ?? 0

  const rows = view === ATTENTION ? attention : data?.data.filter((t) => t.queue === view)
  const meta = view === ATTENTION ? null : GROUP_META[view]

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Điều phối task</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-luna-body">
          Mỗi nhóm có hàng đợi riêng. Admin không nhận task mà giao lại cho nhân viên cùng nhóm hoặc thu hồi task bị treo.
        </p>
      </header>

      <Notice message={notice} onClose={clearNotice} />

      {/* Chọn hàng đợi: một dải liền, mỗi ô là số liệu thật của hàng đợi đó */}
      <nav aria-label="Hàng đợi" className="grid grid-cols-2 overflow-hidden rounded-lg border border-luna-line sm:grid-cols-3 lg:grid-cols-6">
        <QueueTab
          active={view === ATTENTION}
          onClick={() => update({ queue: undefined, status: undefined, page: undefined })}
          label="Cần điều phối"
          unit="task"
          value={attention?.length}
          valueTone={staleTotal > 0 ? 'text-luna-danger' : 'text-luna-text'}
          sub={attention ? (staleTotal > 0 ? `${staleTotal} giữ quá hạn` : 'Không có task treo') : '…'}
          subTone={staleTotal > 0 ? 'text-luna-danger' : undefined}
        />
        {GROUP_ORDER.map((g) => {
          const s = summary?.find((x) => x.queue === g)
          const stale = staleOf(g)
          const members = membersOf(g)
          return (
            <QueueTab
              key={g}
              active={view === g}
              onClick={() => update({ queue: g, page: undefined })}
              label={GROUP_META[g].label}
              value={s?.open}
              sub={
                s ? (
                  <>
                    <span className="luna-num">{s.in_progress}</span> đang xử lý
                    {stale > 0 ? (
                      <span className="text-luna-danger"> · <span className="luna-num">{stale}</span> quá hạn</span>
                    ) : members !== undefined ? (
                      <> · <span className="luna-num">{members}</span> NV</>
                    ) : null}
                  </>
                ) : (
                  '…'
                )
              }
            />
          )
        })}
      </nav>

      <section aria-labelledby="queue-title" className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="queue-title" className="text-xl font-semibold text-luna-text">
              {meta ? `Hàng đợi ${meta.label}` : 'Task cần điều phối'}
            </h2>
            <p className="mt-1 text-sm text-luna-body">
              {meta
                ? `${meta.description} Task cũ nhất lên trước.${view === 'REVIEW' ? ' Mỗi task được giữ tối đa 2 giờ.' : ''}`
                : 'Task bị giữ quá hạn hoặc chờ nhận lâu nhất ở cả 5 hàng đợi.'}
            </p>
          </div>
          {meta && (
            <div role="tablist" aria-label="Trạng thái" className="flex gap-1 shadow-[inset_0_-1px_0_var(--color-luna-line)]">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={tab.id === status}
                  onClick={() => update({ status: tab.id === 'ALL' ? undefined : tab.id, page: undefined })}
                  className={`inline-flex h-9 shrink-0 items-center border-b-2 px-3 text-sm font-medium transition-colors ${
                    tab.id === status ? 'border-luna-primary text-luna-text' : 'border-transparent text-luna-body hover:text-luna-text'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-luna-danger/40 bg-luna-danger-fill/60 px-4 py-2.5 text-sm text-luna-danger">
            Không tải được hàng đợi. {error}
            <button type="button" onClick={reload} className="font-semibold underline underline-offset-4">
              Thử lại
            </button>
          </p>
        )}

        <div className="overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40">
          {!rows && !error && (
            <div className="flex flex-col gap-px">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="h-16 animate-pulse bg-white/[0.02]" />
              ))}
            </div>
          )}

          {rows && rows.length === 0 && (
            <p className="flex flex-col items-center gap-1.5 py-12 text-center text-sm text-luna-body">
              <Icon name="task_alt" className="text-2xl text-luna-primary" />
              {meta ? `Hàng đợi ${meta.label} không có task nào ở trạng thái này.` : 'Cả 5 hàng đợi đều thông suốt, chưa có task nào cần điều phối.'}
            </p>
          )}

          {rows && rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-luna-line text-xs font-medium uppercase tracking-wider text-luna-body">
                    <th scope="col" className="px-5 py-3 font-medium">Task</th>
                    <th scope="col" className="px-4 py-3 font-medium">Người xử lý</th>
                    <th scope="col" className="px-4 py-3 font-medium">Chờ từ</th>
                    <th scope="col" className="px-4 py-3 font-medium">Trạng thái</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-luna-line">
                  {rows.map((task) => (
                    <tr key={task.task_id} className={isTaskStale(task, now) ? 'bg-luna-danger-fill/20' : undefined}>
                      <td className="px-5 py-3.5">
                        <p className="line-clamp-1 text-sm font-semibold text-luna-text">{task.title}</p>
                        <p className="mt-0.5 text-xs text-luna-body">
                          {!meta && <span className="text-luna-text">{GROUP_META[task.queue].label} · </span>}
                          {TASK_TYPE_LABEL[task.task_type]}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-sm">
                        {task.assignee ? (
                          <>
                            <p className="font-medium text-luna-text">{task.assignee.user_name}</p>
                            <p className="text-xs text-luna-body">Nhận {timeAgo(task.claimed_at, now)}</p>
                          </>
                        ) : (
                          <span className="text-luna-muted">Chưa có</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-sm text-luna-body">{timeAgo(task.created_at, now)}</td>
                      <td className="px-4 py-3.5">
                        <TaskStatusPill task={task} now={now} />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-2">
                          {task.status === 'IN_PROGRESS' && (
                            <button type="button" onClick={() => openRevoke(task)} className={ghostBtn}>
                              Thu hồi
                            </button>
                          )}
                          <button type="button" onClick={() => openReassign(task)} className="nx-gold inline-flex h-9 items-center px-4 text-sm!">
                            {task.assignee ? 'Giao lại' : 'Giao task'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {meta && data && data.pagination.total_pages > 1 && (
            <div className="border-t border-luna-line px-5 py-3">
              <Pagination page={data.pagination.page} totalPages={data.pagination.total_pages} onChange={(p) => update({ page: String(p) })} />
            </div>
          )}
        </div>
      </section>

      {dialog}
    </div>
  )
}

function QueueTab({
  active,
  onClick,
  label,
  value,
  valueTone = 'text-luna-text',
  sub,
  subTone,
  unit = 'chờ',
}: {
  active: boolean
  onClick: () => void
  label: string
  value: number | undefined
  valueTone?: string
  sub: ReactNode
  subTone?: string
  unit?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-w-0 flex-col items-start gap-1 border-b border-r border-luna-line px-4 py-3 text-left transition-colors last:border-r-0 ${
        active ? 'bg-luna-primary/10 shadow-[inset_0_-2px_0_var(--color-luna-primary)]' : 'bg-luna-elevated/40 hover:bg-white/[0.03]'
      }`}
    >
      <span className={`truncate text-xs font-medium uppercase tracking-wider ${active ? 'text-luna-primary' : 'text-luna-body'}`}>{label}</span>
      <span className="flex items-baseline gap-1.5">
        <span className={`luna-num text-2xl font-bold leading-none tracking-tight ${valueTone}`}>{value == null ? '–' : formatCount(value)}</span>
        <span className="text-xs text-luna-body">{unit}</span>
      </span>
      <span className={`truncate text-xs ${subTone ?? 'text-luna-body'}`}>{sub}</span>
    </button>
  )
}
