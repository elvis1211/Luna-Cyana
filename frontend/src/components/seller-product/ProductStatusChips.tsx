import type { SellerProductSummary } from '../../types/sellerProduct'
import { Pill } from '../buyer/BuyerUi'
import type { PillTone } from '../buyer/BuyerUi'

const STATUS: Record<SellerProductSummary['status'], { label: string; tone: PillTone; icon: string }> = {
  DRAFT: { label: 'Bản nháp', tone: 'mute', icon: 'draft' },
  PENDING_REVIEW: { label: 'Chờ duyệt', tone: 'warn', icon: 'hourglass_top' },
  APPROVED: { label: 'Đã duyệt', tone: 'ok', icon: 'check_circle' },
  REJECTED: { label: 'Không đạt', tone: 'alert', icon: 'cancel' },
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
  // Sản phẩm đã duyệt có bản sửa: trạng thái của bản sửa là trạng thái chính, bản cũ vẫn đang bán
  const s = status === 'APPROVED' && revisionStatus === 'PENDING_REVIEW'
    ? { ...STATUS.PENDING_REVIEW, label: 'Chờ duyệt bản sửa' }
    : status === 'APPROVED' && revisionStatus === 'REJECTED'
      ? { ...STATUS.REJECTED, label: 'Bản sửa không đạt' }
      : STATUS[status]
  return (
    <span className="flex flex-wrap gap-1.5">
      <Pill tone={s.tone} icon={s.icon}>{s.label}</Pill>
      {submissionNo > 1 && <Pill tone="mute">Lần gửi {submissionNo}</Pill>}
      {status === 'APPROVED' && revisionStatus && <Pill tone="mute">Vẫn đang bán bản cũ</Pill>}
      {locked && <Pill tone="mute" icon="lock">Đang khoá chỉnh sửa</Pill>}
    </span>
  )
}
