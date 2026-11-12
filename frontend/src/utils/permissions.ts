// Kiểm tra quyền theo mã permission (BR-STA-03: kiểm tra theo quyền, không theo tên nhóm).
// Token có thể kèm phạm vi, vd. "PRODUCT.APPROVE:ALL" (xem StaffScope ở backend).
import type { User } from '../types/auth'

export function hasPermission(user: Pick<User, 'permissions'> | null | undefined, code: string): boolean {
  return (user?.permissions ?? []).some((token) => token === code || token.startsWith(`${code}:`))
}

/** Đủ quyền xem hàng đợi REVIEW */
export const canViewReviewQueue = (user: Pick<User, 'permissions'> | null | undefined) =>
  hasPermission(user, 'TASK.VIEW') && hasPermission(user, 'PRODUCT.REVIEW')
