import { useEffect, useState } from 'react'
import { Alert } from '../../common/Alert'
import { getErrorMessage } from '../../../services/apiError'
import { reviewTaskService } from '../../../services/reviewTaskService'

/** Số liệu hàng đợi REVIEW lấy từ tổng số bản ghi của từng trạng thái (dùng ở dashboard Staff và Admin). */
export function ReviewSummaryCards() {
  const [counts, setCounts] = useState<{ open: number; inProgress: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      reviewTaskService.listReviewTasks({ status: 'OPEN', size: 1 }),
      reviewTaskService.listReviewTasks({ status: 'IN_PROGRESS', size: 1 }),
    ])
      .then(([open, inProgress]) => {
        if (active) setCounts({ open: open.pagination.total_items, inProgress: inProgress.pagination.total_items })
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [])

  if (error) return <Alert>Không tải được số liệu kiểm duyệt. {error}</Alert>

  const cards = [
    { label: 'Hồ sơ chờ nhận', value: counts?.open },
    { label: 'Đang được xử lý', value: counts?.inProgress },
  ]
  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {cards.map((card) => (
        <div key={card.label} className="rounded-xl border border-luna-elevated/60 bg-luna-card p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-luna-muted">{card.label}</p>
          <p className="mt-3 font-display text-5xl font-medium text-luna-text">{card.value ?? '–'}</p>
        </div>
      ))}
    </section>
  )
}
