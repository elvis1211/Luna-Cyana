import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { AuditActionPill, Notice, TaskStatusPill } from '../../components/admin/staffAdminUi'
import { GROUP_META, GROUP_ORDER, TARGET_LABEL, TASK_TYPE_LABEL, adminCard, adminTag, isTaskStale, timeAgo } from '../../components/admin/staffAdminConfig'
import { useTaskActions } from '../../components/admin/useTaskActions'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService, listAllStaff } from '../../services/adminStaffService'
import type { AdminStaff, AdminTask, AuditLog, QueueSummary } from '../../types/adminStaff'
import type { StaffGroupCode } from '../../types/user'
import { formatCount } from '../../utils/format'
import { ADMIN_PATHS, adminTasksPath } from '../../utils/adminPaths'

const POLL_MS = 60_000
const ATTENTION_LIMIT = 6

interface Overview {
  summary: QueueSummary[]
  staff: AdminStaff[]
  tasks: AdminTask[]
  audits: AuditLog[]
  syncedAt: number
}

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

async function loadOverview(): Promise<Overview> {
  const [summary, staff, taskPages, audits] = await Promise.all([
    adminStaffService.getQueueSummary(),
    listAllStaff(),
    Promise.all(GROUP_ORDER.map((queue) => adminStaffService.listTasks({ queue, size: 50 }))),
    adminStaffService.listAuditLogs({ size: 6 }),
  ])
  return {
    summary: summary.queues,
    staff,
    tasks: taskPages.flatMap((page) => page.data),
    audits: audits.data,
    syncedAt: Date.now(),
  }
}

function GroupCard({ group, summary, members, stale }: { group: StaffGroupCode; summary?: QueueSummary; members?: number; stale: number }) {
  const meta = GROUP_META[group]
  const loading = summary === undefined
  return (
    <Link
      to={adminTasksPath(group)}
      className={`${adminCard} group relative flex min-w-0 flex-col gap-5 overflow-hidden p-6 transition hover:border-luna-primary/30`}
    >
      <p className="flex items-center gap-2 text-base leading-6 text-luna-text">
        <Icon name={meta.icon} className="shrink-0 text-xl text-luna-primary" />
        <span className="truncate">{meta.label}</span>
      </p>
      <div>
        {loading ? (
          <span className="inline-block h-10 w-20 animate-pulse rounded-md bg-white/5" />
        ) : (
          <p className="text-[2.5rem] font-bold leading-none text-luna-primary tabular-nums">{formatCount(summary.open)}</p>
        )}
        <p className="mt-2 text-sm text-luna-muted">task chờ nhận</p>
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/5 pt-4 text-sm text-luna-body">
        <span>
          <b className="font-bold text-luna-text tabular-nums">{loading ? '–' : formatCount(summary.in_progress)}</b> đang xử lý
        </span>
        {members !== undefined && (
          <span className="inline-flex items-center gap-1 text-luna-muted">
            <Icon name="group" className="text-sm!" />
            {members} nhân viên
          </span>
        )}
        {stale > 0 && (
          <span className="inline-flex items-center gap-1 text-luna-danger">
            <Icon name="schedule" className="text-sm!" />
            {stale} giữ quá lâu
          </span>
        )}
      </p>
      <span aria-hidden className="absolute inset-x-6 bottom-0 h-0.5 rounded-full bg-gradient-to-r from-luna-primary/70 via-luna-primary/20 to-transparent opacity-60 transition group-hover:opacity-100" />
    </Link>
  )
}

function AttentionTable({
  tasks,
  now,
  onReassign,
  onRevoke,
}: {
  tasks: AdminTask[] | undefined
  now: number
  onReassign: (task: AdminTask) => void
  onRevoke: (task: AdminTask) => void
}) {
  if (!tasks) {
    return (
      <div className="flex flex-col gap-3 pt-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
        ))}
      </div>
    )
  }
  if (tasks.length === 0) {
    return (
      <p className="flex flex-col items-center gap-2 py-12 text-center text-sm text-luna-muted">
        <Icon name="task_alt" className="text-3xl text-luna-primary" />
        Cả 5 hàng đợi đều thông suốt, chưa có task nào cần điều phối.
      </p>
    )
  }
  return (
    <ul className="flex flex-col border-t border-white/5">
      {tasks.map((task) => (
        <li key={task.task_id} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-b-0 last:pb-0 md:flex-row md:items-center md:gap-5">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-1 text-base font-medium text-luna-text">{task.title}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-luna-muted">
              <span className="inline-flex items-center gap-1 text-luna-body">
                <Icon name={GROUP_META[task.queue].icon} className="text-sm! text-luna-primary" />
                {GROUP_META[task.queue].label}
              </span>
              <span aria-hidden>·</span>
              {TASK_TYPE_LABEL[task.task_type]}
            </p>
          </div>
          <div className="text-sm md:w-44 md:shrink-0">
            {task.assignee ? (
              <>
                <p className="truncate font-medium text-luna-text">{task.assignee.user_name}</p>
                <p className="text-luna-muted">Nhận {timeAgo(task.claimed_at, now)}</p>
              </>
            ) : (
              <>
                <p className="text-luna-muted">Chưa có người nhận</p>
                <p className="text-luna-muted">Tạo {timeAgo(task.created_at, now)}</p>
              </>
            )}
          </div>
          <div className="md:w-32 md:shrink-0 md:text-center">
            <TaskStatusPill task={task} now={now} />
          </div>
          <div className="flex gap-2 md:w-52 md:shrink-0 md:justify-end">
            {task.status === 'IN_PROGRESS' && (
              <button
                type="button"
                onClick={() => onRevoke(task)}
                className="inline-flex min-h-10 items-center rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-danger/50 hover:text-luna-danger"
              >
                Thu hồi
              </button>
            )}
            <button type="button" onClick={() => onReassign(task)} className="nx-gold inline-flex min-h-10 items-center px-4">
              {task.assignee ? 'Giao lại' : 'Giao task'}
            </button>
          </div>
        </li>
      ))}
    </ul>
  )
}

function ActivityPanel({ audits, now }: { audits: AuditLog[] | undefined; now: number }) {
  return (
    <section aria-labelledby="activity-title" className={`${adminCard} flex flex-col p-6 sm:p-8`}>
      <h2 id="activity-title" className="bm-ui-title text-2xl text-luna-text sm:text-[1.75rem]">
        Hoạt động gần đây
      </h2>
      <p className="mt-2 text-base leading-6 text-luna-muted">Thao tác mới nhất của nhân viên và hệ thống.</p>
      <ul className="mt-6 flex flex-col border-t border-white/5">
        {!audits &&
          Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="py-4">
              <div className="h-12 animate-pulse rounded-lg bg-white/[0.03]" />
            </li>
          ))}
        {audits?.map((log) => {
          const title = typeof log.after_data?.title === 'string' ? log.after_data.title : TARGET_LABEL[log.target_type] ?? log.target_type
          return (
            <li key={log.audit_id} className="flex flex-col gap-2 border-b border-white/5 py-4 last:border-b-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <AuditActionPill action={log.action} />
                <time dateTime={log.created_at} className="shrink-0 text-xs text-luna-muted">
                  {timeAgo(log.created_at, now)}
                </time>
              </div>
              <p className="line-clamp-1 text-base font-medium text-luna-text">{title}</p>
              <p className="text-sm text-luna-muted">bởi {log.actor.user_name}</p>
            </li>
          )
        })}
        {audits?.length === 0 && <li className="py-8 text-center text-sm text-luna-muted">Chưa có hoạt động nào.</li>}
      </ul>
      <Link to={ADMIN_PATHS.auditLogs} className="mt-6 inline-flex items-center gap-2 self-start text-sm font-semibold text-luna-primary hover:text-luna-primary-soft">
        Xem toàn bộ nhật ký <Icon name="arrow_forward" className="text-base" />
      </Link>
    </section>
  )
}

/** Dashboard Admin: theo dõi 5 nhóm Staff độc lập và điều phối task đang tắc. */
export function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null)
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

  useEffect(() => {
    let active = true
    loadOverview()
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  useEffect(() => {
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [reload])

  const summaryOf = (group: StaffGroupCode) => data?.summary.find((s) => s.queue === group)
  const membersOf = (group: StaffGroupCode) => data?.staff.filter((s) => !s.is_locked && s.staff_groups.includes(group)).length
  const staleOf = (group: StaffGroupCode) => data?.tasks.filter((t) => t.queue === group && isTaskStale(t, now)).length ?? 0

  // Task giữ quá lâu lên trước, sau đó là task chờ nhận lâu nhất
  const attention = data?.tasks
    .filter((t) => isTaskStale(t, now) || t.status === 'OPEN')
    .sort((a, b) => Number(isTaskStale(b, now)) - Number(isTaskStale(a, now)) || a.created_at.localeCompare(b.created_at))
  const staleTotal = data?.tasks.filter((t) => isTaskStale(t, now)).length ?? 0

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Bảng điều khiển</h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">
            Tổng quan 5 nhóm nhân viên, hàng đợi task và những việc cần điều phối trong ngày.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/5 bg-luna-surface px-3 font-mono text-xs text-luna-muted">
            <span aria-hidden className="size-2 rounded-full bg-luna-primary" />
            Đồng bộ lúc:
            <time className="font-semibold tabular-nums text-luna-text">{data ? clock.format(data.syncedAt) : '--:--:--'}</time>
          </span>
          <button
            type="button"
            onClick={reload}
            aria-label="Làm mới số liệu"
            title="Làm mới"
            className="grid size-10 place-items-center rounded-lg border border-white/5 bg-luna-surface text-luna-body transition hover:border-luna-primary/40 hover:text-luna-primary"
          >
            <Icon name="refresh" className="text-xl" />
          </button>
        </div>
      </header>

      <Notice message={notice} onClose={clearNotice} />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu điều hành. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="5 nhóm nhân viên" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {GROUP_ORDER.map((group) => (
          <GroupCard key={group} group={group} summary={summaryOf(group)} members={membersOf(group)} stale={staleOf(group)} />
        ))}
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="attention-title" className={`${adminCard} flex min-w-0 flex-col gap-6 p-6 sm:p-8`}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 id="attention-title" className="bm-ui-title text-2xl text-luna-text sm:text-[1.75rem]">
                Task cần điều phối
              </h2>
              <p className="mt-2 text-base text-luna-muted">Task bị giữ quá lâu hoặc chờ nhận lâu nhất ở cả 5 hàng đợi.</p>
            </div>
            {attention && (
              <span
                className={`${adminTag} self-start ${
                  staleTotal > 0 ? 'border-luna-danger/50 bg-luna-danger-fill/60 text-luna-danger' : 'border-white/5 bg-luna-bg text-luna-body'
                }`}
              >
                {staleTotal > 0 ? `${staleTotal} task giữ quá lâu` : `${attention.length} task chờ nhận`}
              </span>
            )}
          </div>
          <AttentionTable tasks={attention?.slice(0, ATTENTION_LIMIT)} now={now} onReassign={openReassign} onRevoke={openRevoke} />
          {attention && attention.length > ATTENTION_LIMIT && (
            <Link to={ADMIN_PATHS.tasks} className="inline-flex items-center gap-2 self-start text-sm font-semibold text-luna-primary hover:text-luna-primary-soft">
              Xem thêm {attention.length - ATTENTION_LIMIT} task <Icon name="arrow_forward" className="text-base" />
            </Link>
          )}
        </section>

        <ActivityPanel audits={data?.audits} now={now} />
      </div>

      {dialog}
    </div>
  )
}
