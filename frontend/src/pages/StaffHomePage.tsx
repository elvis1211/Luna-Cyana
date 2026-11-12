import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { LeaseTimer } from '../components/staff/LeaseTimer'
import { Photo } from '../components/staff/ReviewGallery'
import { ReviewSummaryCards } from '../components/staff/ReviewSummaryCards'
import { reviewCard } from '../components/staff/reviewStyles'
import { reviewTaskService } from '../services/reviewTaskService'
import { useAuth } from '../state/authStore'
import type { ReviewQueueTask } from '../types/reviewTask'
import { canViewReviewQueue } from '../utils/permissions'
import { INVENTORY_LABEL, REQUEST_TYPE_LABEL } from '../utils/reviewCriteria'
import { STAFF_REVIEW_PATH, staffReviewDetailPath } from '../utils/staffPaths'

/** Dashboard REVIEW là dashboard cá nhân (§25): task mình đang giữ + số liệu hàng đợi chung. */
export function StaffHomePage() {
  const { user } = useAuth()
  const reviewer = canViewReviewQueue(user)
  return (
    <>
      <header className="flex flex-col gap-2">
        <Eyebrow>BẢNG ĐIỀU KHIỂN NHÂN VIÊN</Eyebrow>
        <h1 className="font-display text-4xl leading-12 text-stone-100">Dashboard kiểm duyệt</h1>
        <p className="text-sm leading-5 text-stone-300">
          Đang đăng nhập: <span className="font-semibold text-stone-100">{user?.user_name}</span> ({user?.user_mail}).
        </p>
      </header>
      {reviewer ? (
        <>
          <MyTask userId={user?.user_id} />
          <ReviewSummaryCards />
          <Link to={STAFF_REVIEW_PATH} className="inline-flex items-center gap-2 self-start text-sm font-semibold text-amber-300 hover:text-amber-200">
            Mở hàng đợi chung <Icon name="arrow_forward" className="text-base" />
          </Link>
        </>
      ) : (
        <p className={`text-sm text-stone-400 ${reviewCard}`}>
          Tài khoản của bạn chưa thuộc nhóm REVIEW nên không có hàng đợi kiểm duyệt. Liên hệ Admin nếu cần được phân quyền.
        </p>
      )}
    </>
  )
}

function MyTask({ userId }: { userId: number | string | undefined }) {
  const [task, setTask] = useState<ReviewQueueTask | null | undefined>(undefined)

  useEffect(() => {
    let active = true
    reviewTaskService
      .listReviewTasks({ status: 'IN_PROGRESS', size: 100 })
      .then((res) => active && setTask(res.data.find((t) => String(t.assignee_id) === String(userId)) ?? null))
      .catch(() => active && setTask(null))
    return () => {
      active = false
    }
  }, [userId])

  if (task === undefined) return <p className="text-sm text-stone-400">Đang tải task của bạn…</p>

  return (
    <section aria-label="Task bạn đang giữ" className={reviewCard}>
      <h2 className="text-base font-bold text-stone-100">Task bạn đang giữ</h2>
      {task ? (
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          {task.review.cover_url && <Photo url={task.review.cover_url} alt="" className="size-14 shrink-0 rounded-lg object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="text-[0.6875rem] text-stone-500">
              {INVENTORY_LABEL[task.review.inventory_type]} · {REQUEST_TYPE_LABEL[task.review.type]}
            </p>
            <p className="truncate text-sm font-bold text-stone-50">{task.review.product_name}</p>
          </div>
          <div className="flex items-center gap-3">
            {task.lease_expires_at && <LeaseTimer expiresAt={task.lease_expires_at} />}
            <Link to={staffReviewDetailPath(task.review.request_id)} className="nx-gold inline-flex min-h-9 items-center px-4 text-xs!">
              Tiếp tục xử lý
            </Link>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-stone-400">Bạn chưa nhận task nào. Vào hàng đợi chung để nhận hồ sơ nộp sớm nhất.</p>
      )}
    </section>
  )
}
