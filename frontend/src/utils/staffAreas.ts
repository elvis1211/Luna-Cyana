// Khu vực trong console Staff và quyền cần có. Dùng chung cho StaffGroupGuard, menu ConsoleLayout và điều hướng sau đăng nhập.
import type { User } from '../types/auth'
import { canHandleComplaints, canManageAuctions, canViewFinance, canViewReviewQueue, canViewWarehouse } from './permissions'

type StaffAccessUser = Pick<User, 'permissions' | 'staff_groups'> | null | undefined
type Check = (user: StaffAccessUser) => boolean

export const STAFF_AREAS = {
  review: { name: 'Thẩm định & Kiểm duyệt (REVIEW)', check: canViewReviewQueue },
  warehouse: { name: 'Kho & Vận hành (OPERATIONS)', check: canViewWarehouse },
  auction: { name: 'Đấu giá (AUCTION)', check: canManageAuctions },
  finance: { name: 'Tài chính (FINANCE)', check: canViewFinance },
  support: { name: 'Chăm sóc khách hàng (SUPPORT)', check: canHandleComplaints },
} satisfies Record<string, { name: string; check: Check }>

export type StaffArea = keyof typeof STAFF_AREAS

/**
 * Staff có mở được đường dẫn /staff/<khu>/... không. Trang chung (/staff/home, /staff/tasks) luôn mở được;
 * trang của khu vực khác nhóm thì không (tránh đăng nhập xong rơi vào trang "dành cho nhóm khác").
 */
export function canOpenStaffPath(user: StaffAccessUser, path: string): boolean {
  const segment = path.split(/[?#]/)[0].split('/')[2]?.toLowerCase() ?? ''
  const area = (STAFF_AREAS as Record<string, { check: Check }>)[segment]
  return !area || area.check(user)
}
