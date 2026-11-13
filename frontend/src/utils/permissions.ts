// Kiểm tra quyền theo mã permission (BR-STA-03: kiểm tra theo quyền, không theo tên nhóm).
// Token có thể kèm phạm vi, vd. "PRODUCT.APPROVE:ALL" (xem StaffScope ở backend).
import type { User } from '../types/auth'

export function hasPermission(user: Pick<User, 'permissions'> | null | undefined, code: string): boolean {
  return (user?.permissions ?? []).some((token) => token === code || token.startsWith(`${code}:`))
}

/** Đủ quyền xem hàng đợi REVIEW */
export const canViewReviewQueue = (user: Pick<User, 'permissions'> | null | undefined) =>
  hasPermission(user, 'TASK.VIEW') && hasPermission(user, 'PRODUCT.REVIEW')

/** Nhóm OPERATIONS: được xem nhập kho hoặc xuất kho */
export const canViewWarehouse = (user: Pick<User, 'permissions'> | null | undefined) =>
  hasPermission(user, 'INBOUND.VIEW') || hasPermission(user, 'OUTBOUND.VIEW')

/** Nhóm FINANCE: giải ngân cho người bán, đối soát COD, báo cáo doanh thu */
export const canViewFinance = (user: Pick<User, 'permissions'> | null | undefined) => hasPermission(user, 'PAYOUT.VIEW')

/** Nhóm SUPPORT (CSKH): tiếp nhận & xử lý khiếu nại trả hàng. COMPLAINT.VIEW là quyền đề xuất; REPUTATION.PENALTY.VIEW chỉ nhóm SUPPORT có (V23). */
export const canHandleComplaints = (user: Pick<User, 'permissions'> | null | undefined) =>
  hasPermission(user, 'COMPLAINT.VIEW') || hasPermission(user, 'REPUTATION.PENALTY.VIEW')

/** Nhóm AUCTION: định giá ký gửi, thiết lập / lên lịch / giám sát phiên đấu giá */
export const canManageAuctions = (user: Pick<User, 'permissions'> | null | undefined) =>
  hasPermission(user, 'AUCTION.SETUP') || hasPermission(user, 'AUCTION.SCHEDULE') || hasPermission(user, 'CONSIGNMENT.PROPOSE')
