import type { SubmissionRound } from '../../../types/reviewTask'
import { formatViDateTime } from '../../../utils/format'
import { chipCoral, chipCyan, chipMuted, reviewCard, reviewCardTitle, reviewTile } from './reviewStyles'

const RESULT: Record<SubmissionRound['result'], { label: string; cls: string }> = {
  PENDING: { label: 'Đang chờ', cls: chipMuted },
  APPROVED: { label: 'Phê duyệt', cls: chipCyan },
  REJECTED: { label: 'Không đạt', cls: chipCoral },
}

/** Lịch sử các lượt gửi của cùng hồ sơ (Lần gửi: N), mới nhất ở trên. */
export function SubmissionHistory({ history, showReviewer = true }: { history: SubmissionRound[]; showReviewer?: boolean }) {
  const rounds = [...history].sort((a, b) => b.submission_no - a.submission_no)
  return (
    <section aria-labelledby="history-title" className={reviewCard}>
      <h2 id="history-title" className={reviewCardTitle}>Lịch sử lượt gửi</h2>
      <ol className="mt-4 flex flex-col gap-3">
        {rounds.map((round) => (
          <li key={round.submission_no} className={`p-3.5 ${reviewTile}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-luna-text">Lần gửi {round.submission_no}</p>
              <span className={RESULT[round.result].cls}>{RESULT[round.result].label}</span>
            </div>
            <p className="mt-1 text-[0.6875rem] text-luna-muted">
              Gửi lúc {formatViDateTime(round.submitted_at)}
              {round.reviewed_at && ` · Xử lý lúc ${formatViDateTime(round.reviewed_at)}`}
              {showReviewer && round.reviewer_name && ` bởi ${round.reviewer_name}`}
            </p>
            {round.feedback && <p className="mt-2 break-words text-xs leading-5 text-luna-body">Phản hồi của bộ phận kiểm duyệt: {round.feedback}</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}
