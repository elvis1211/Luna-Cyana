import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Pagination } from '../../components/common/Pagination'
import { Notice, TaskStatusPill } from '../../components/admin/staffAdminUi'
import { GROUP_META, GROUP_ORDER, TASK_TYPE_LABEL, adminCard, timeAgo, isStaffGroup } from '../../components/admin/staffAdminConfig'
import { useTaskActions } from '../../components/admin/useTaskActions'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService } from '../../services/adminStaffService'
import type { AdminTaskList, QueueSummary } from '../../types/adminStaff'
import type { StaffGroupCode } from '../../types/user'

const PAGE_SIZE = 10
type StatusFilter = 'ALL' | 'OPEN' | 'IN_PROGRESS'
const STATUS_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'OPEN', label: 'Đang chờ nhận' },
  { id: 'IN_PROGRESS', label: 'Đang xử lý' },
]

/** Điều phối task của 5 hàng đợi: Admin không nhận task, chỉ giao lại hoặc thu hồi. */
export function AdminTasksPage() {
  const [params, setParams] = useSearchParams()
  const queueParam = params.get('queue')
  const queue: StaffGroupCode = isStaffGroup(queueParam) ? queueParam : 'REVIEW'
  const statusParam = params.get('status')
  const status: StatusFilter = statusParam === 'OPEN' || statusParam === 'IN_PROGRESS' ? statusParam : 'ALL'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [data, setData] = useState<AdminTaskList | null>(null)
  const [summary, setSummary] = useState<QueueSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const now = useNow(30_000)
  const clearNotice = useCallback(() => setNotice(null), [])
  const { openReassign, openRevoke, dialog } = useTaskActions((message) => {
    setNotice(message)
    setTick((t) => t + 1)
  })

  useEffect(() => {
    let active = true
    Promise.all([
      adminStaffService.listTasks({ queue, status: status === 'ALL' ? undefined : status, page, size: PAGE_SIZE }),
      adminStaffService.getQueueSummary(),
    ])
      .then(([tasks, counts]) => {
        if (!active) return
        setData(tasks)
        setSummary(counts.queues)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [queue, status, page, tick])

  function update(next: Record<string, string | undefined>) {
    const sp = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    setParams(sp)
  }

  const meta = GROUP_META[queue]
  // Dữ liệu cũ của hàng khác vẫn còn trong lúc tải hàng mới
  const rows = data?.data.filter((t) => t.queue === queue)

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Điều phối task</h1>
        <p className="mt-1 max-w-2xl text-base text-luna-body">
          Mỗi nhóm có hàng đợi riêng. Admin không nhận task mà giao lại cho nhân viên cùng nhóm hoặc thu hồi task bị treo.
        </p>
      </header>

      <Notice message={notice} onClose={clearNotice} />

      <nav aria-label="Hàng đợi" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {GROUP_ORDER.map((g) => {
          const s = summary?.find((x) => x.queue === g)
          const active = g === queue
          return (
            <button
              key={g}
              type="button"
              aria-pressed={active}
              onClick={() => update({ queue: g, page: undefined })}
              className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition ${
                active ? 'border-luna-primary/50 bg-luna-primary/10' : 'border-white/5 bg-luna-surface hover:border-white/15'
              }`}
            >
              <span className={`flex items-center gap-2 text-sm font-semibold ${active ? 'text-luna-primary' : 'text-luna-text'}`}>
                <Icon name={GROUP_META[g].icon} className="text-lg" />
                {GROUP_META[g].label}
              </span>
              <span className="text-xs text-luna-muted">
                {s ? (
                  <>
                    <b className="font-bold text-luna-text tabular-nums">{s.open}</b> chờ · <b className="font-bold text-luna-text tabular-nums">{s.in_progress}</b> đang xử lý
                  </>
                ) : (
                  '…'
                )}
              </span>
            </button>
          )
        })}
      </nav>

      <section aria-labelledby="queue-title" className={`${adminCard} flex min-w-0 flex-col gap-6 p-6 sm:p-8`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 id="queue-title" className="bm-ui-title flex items-center gap-2 text-2xl text-luna-text sm:text-[1.75rem]">
              Hàng đợi {meta.label}
            </h2>
            <p className="mt-2 text-base text-luna-muted">
              {meta.description} Task cũ nhất lên trước.{queue === 'REVIEW' && ' Mỗi task được giữ tối đa 2 giờ.'}
            </p>
          </div>
          <div role="tablist" aria-label="Trạng thái" className="flex gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={tab.id === status}
                onClick={() => update({ status: tab.id === 'ALL' ? undefined : tab.id, page: undefined })}
                className={`inline-flex min-h-9 shrink-0 items-center rounded-lg border px-3 text-sm font-semibold transition ${
                  tab.id === status ? 'border-luna-primary/50 bg-luna-primary/10 text-luna-primary' : 'border-white/5 bg-luna-bg text-luna-body hover:text-luna-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
            Không tải được hàng đợi. {error}
            <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
              Thử lại
            </button>
          </p>
        )}

        {!rows && !error && (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
            ))}
          </div>
        )}

        {rows && rows.length === 0 && (
          <p className="flex flex-col items-center gap-2 py-12 text-center text-sm text-luna-muted">
            <Icon name="task_alt" className="text-3xl text-luna-primary" />
            Hàng đợi {meta.label} không có task nào ở trạng thái này.
          </p>
        )}

        {rows && rows.length > 0 && (
          <div className="-mx-6 overflow-x-auto px-6 sm:-mx-8 sm:px-8">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-y border-white/5 text-xs font-semibold uppercase tracking-[0.08em] text-luna-muted">
                  <th scope="col" className="py-4 pr-4 font-semibold">Task</th>
                  <th scope="col" className="px-4 py-4 font-semibold">Người xử lý</th>
                  <th scope="col" className="px-4 py-4 font-semibold">Chờ từ</th>
                  <th scope="col" className="px-4 py-4 text-center font-semibold">Trạng thái</th>
                  <th scope="col" className="py-4 pl-4 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((task) => (
                  <tr key={task.task_id} className="border-b border-white/5 last:border-b-0">
                    <td className="py-5 pr-4">
                      <p className="line-clamp-1 text-base font-medium text-luna-text">{task.title}</p>
                      <p className="mt-0.5 text-sm text-luna-muted">{TASK_TYPE_LABEL[task.task_type]}</p>
                    </td>
                    <td className="px-4 py-5 text-sm">
                      {task.assignee ? (
                        <>
                          <p className="font-medium text-luna-text">{task.assignee.user_name}</p>
                          <p className="text-luna-muted">Nhận {timeAgo(task.claimed_at, now)}</p>
                        </>
                      ) : (
                        <span className="text-luna-muted">Chưa có</span>
                      )}
                    </td>
                    <td className="px-4 py-5 text-sm text-luna-body">{timeAgo(task.created_at, now)}</td>
                    <td className="px-4 py-5 text-center">
                      <TaskStatusPill task={task} now={now} />
                    </td>
                    <td className="py-5 pl-4">
                      <div className="flex justify-end gap-2">
                        {task.status === 'IN_PROGRESS' && (
                          <button
                            type="button"
                            onClick={() => openRevoke(task)}
                            className="inline-flex min-h-10 items-center rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-danger/50 hover:text-luna-danger"
                          >
                            Thu hồi
                          </button>
                        )}
                        <button type="button" onClick={() => openReassign(task)} className="nx-gold inline-flex min-h-10 items-center px-4">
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

        {data && <Pagination page={data.pagination.page} totalPages={data.pagination.total_pages} onChange={(p) => update({ page: String(p) })} />}
      </section>

      {dialog}
    </div>
  )
}
