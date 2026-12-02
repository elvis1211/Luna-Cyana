import { Link } from 'react-router-dom'
import type { Complaint, ComplaintReason, ComplaintTask } from '../../../types/support'
import { staffComplaintPath } from '../../../utils/staffPaths'
import { STATUS_LABEL, agoText } from './supportStyles'
import { useAuth } from '../../../state/authStore'
import { sameUser } from '../../../utils/sameUser'

// Thành phần dùng chung cho khu Chăm sóc khách hàng (Staff nhóm SUPPORT)

const REASON: Record<ComplaintReason, { label: string; className: string }> = {
  DEFECTIVE: { label: 'Hàng lỗi', className: 'bg-luna-primary/10 text-luna-primary' },
  DAMAGED: { label: 'Bể vỡ', className: 'bg-luna-danger/15 text-luna-danger' },
  NOT_AS_DESCRIBED: { label: 'Sai mô tả', className: 'bg-luna-bg text-luna-text' },
  MISSING_PARTS: { label: 'Thiếu phụ kiện', className: 'bg-luna-bg text-luna-text' },
}

export function ReasonPill({ reason }: { reason: ComplaintReason }) {
  const r = REASON[reason]
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-semibold ${r.className}`}>{r.label}</span>
}

const GRID = 'md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,1fr)_auto] md:items-center md:gap-6'

/** Bảng khiếu nại dạng các hàng tách rời: sản phẩm, lý do, người mua + thời gian, nút xử lý */
export function ComplaintTable({ items, now, showStatus = false, onClaim, claiming }: {
  items: Complaint[]
  now: number
  showStatus?: boolean
  /** Có thì hiện nút "Nhận" ngay trên dòng của khiếu nại chưa ai nhận (nhận liên tiếp, không phải vào chi tiết) */
  onClaim?: (task: ComplaintTask, complaint: Complaint) => void
  /** task_id đang được nhận */
  claiming?: string | null
}) {
  return (
    <div role="table" aria-label="Danh sách khiếu nại" className="flex flex-col gap-3">
      <div role="row" className={`hidden px-6 pb-1 text-xs font-medium uppercase tracking-wider text-luna-body ${GRID}`}>
        <span role="columnheader">Sản phẩm</span>
        <span role="columnheader">Lý do</span>
        <span role="columnheader">Người mua</span>
        <span role="columnheader" className="text-right">Thao tác</span>
      </div>
      {items.map((c) => (
        <div
          role="row"
          key={c.complaint_id}
          className={`flex flex-col gap-3 rounded-xl bg-luna-card/70 px-5 py-4 transition hover:bg-luna-card md:px-6 ${GRID}`}
        >
          <div role="cell" className="min-w-0">
            <p className="truncate text-base font-semibold text-luna-text" title={c.product_name}>
              {c.product_name}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              {c.source_type && (
                <span className="rounded-md bg-white/5 px-2 py-0.5 text-luna-body">{c.source_type === 'AUCTION' ? 'Đấu giá' : 'Mua trên sàn'}</span>
              )}
              <TaskTag task={c.task} />
              {showStatus && <span className="text-luna-muted">{STATUS_LABEL[c.status]}</span>}
            </p>
          </div>
          <div role="cell">
            <ReasonPill reason={c.reason} />
          </div>
          <div role="cell" className="min-w-0">
            <p className="truncate text-base text-luna-text">{c.buyer_name}</p>
            <p className="luna-num mt-0.5 text-xs text-luna-muted">{agoText(c.created_at, now)}</p>
          </div>
          <div role="cell" className="flex flex-wrap items-center gap-2 md:justify-end">
            {onClaim && c.task?.status === 'OPEN' && (
              <button
                type="button"
                disabled={claiming != null}
                onClick={() => onClaim(c.task!, c)}
                className="inline-flex min-h-10 items-center justify-center rounded-lg bg-luna-primary px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover disabled:opacity-50"
              >
                {claiming === c.task.task_id ? 'Đang nhận…' : 'Nhận'}
              </button>
            )}
            <Link
              to={staffComplaintPath(c.complaint_id)}
              className={onClaim && c.task?.status === 'OPEN'
                ? 'inline-flex min-h-10 items-center justify-center rounded-lg border border-white/10 px-5 text-sm font-bold text-luna-text transition hover:border-luna-primary/50 hover:text-luna-primary'
                : 'inline-flex min-h-10 items-center justify-center rounded-lg bg-luna-primary px-5 text-sm font-bold text-luna-on-primary transition hover:bg-luna-primary-hover'}
            >
              {c.status === 'NEW' ? 'Xử lý' : 'Xem'}
            </Link>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Ai đang giữ task của khiếu nại: chưa ai nhận / bạn / staff khác */
function TaskTag({ task }: { task?: ComplaintTask | null }) {
  const { user } = useAuth()
  if (!task) return null
  if (task.status === 'OPEN') return <span className="rounded-md bg-luna-warning/10 px-2 py-0.5 text-luna-warning">Chưa ai nhận</span>
  const mine = !!user && sameUser(task.assignee_id, user.user_id)
  return (
    <span className={`rounded-md px-2 py-0.5 ${mine ? 'bg-luna-primary/10 text-luna-primary' : 'bg-white/5 text-luna-body'}`}>
      {mine ? 'Bạn đang xử lý' : `${task.assignee_name ?? 'Staff khác'} đang xử lý`}
    </span>
  )
}

export function SupportFooter() {
  return (
    <footer className="flex flex-col gap-2 border-t border-white/5 pt-6 text-sm text-luna-muted sm:flex-row sm:items-center sm:justify-between">
      <p>© 2026 Luna Cyana Customer Support Operations · Internal Operations Only</p>
      <p className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-luna-primary">
        <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Live secure node // CSKH-DESK-01
      </p>
    </footer>
  )
}
