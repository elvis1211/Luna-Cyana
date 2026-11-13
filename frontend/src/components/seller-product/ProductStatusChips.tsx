import type { SellerProductSummary } from '../../types/sellerProduct'
import { chipCoral, chipCyan, chipLight, chipMuted } from '../staff/reviewStyles'

const STATUS: Record<SellerProductSummary['status'], { label: string; cls: string }> = {
  DRAFT: { label: 'Bản nháp', cls: chipMuted },
  PENDING_REVIEW: { label: 'Chờ duyệt', cls: chipLight },
  APPROVED: { label: 'Đã duyệt', cls: chipCyan },
  REJECTED: { label: 'Không đạt', cls: chipCoral },
}

/** Nhãn trạng thái duyệt + bản sửa + khoá chỉnh sửa của một sản phẩm trong kho Seller. */
export function ProductStatusChips({
  status,
  submissionNo,
  revisionStatus,
  locked,
}: {
  status: SellerProductSummary['status']
  submissionNo: number
  revisionStatus: SellerProductSummary['revision_status']
  locked: boolean
}) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={STATUS[status].cls}>{STATUS[status].label}</span>
      {submissionNo > 1 && <span className={chipMuted}>Lần gửi {submissionNo}</span>}
      {revisionStatus === 'PENDING_REVIEW' && <span className={chipLight}>Bản sửa chờ duyệt</span>}
      {revisionStatus === 'REJECTED' && <span className={chipCoral}>Bản sửa không đạt</span>}
      {locked && <span className={chipMuted}>Đang khoá chỉnh sửa</span>}
    </span>
  )
}
