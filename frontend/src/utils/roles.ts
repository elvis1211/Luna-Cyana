import type { User } from '../types/auth'
import { canOpenStaffPath } from './staffAreas'

// Quy tắc role dùng chung cho điều hướng: role chính, trang chủ theo role, khu vực được phép vào
export type AppRole = 'ADMIN' | 'STAFF' | 'SELLER' | 'BUYER'

// Thứ tự ưu tiên khi một tài khoản có nhiều role
const ROLE_PRIORITY: AppRole[] = ['ADMIN', 'STAFF', 'SELLER', 'BUYER']

const ROLE_HOME: Record<AppRole, string> = {
  ADMIN: '/admin/dashboard',
  STAFF: '/staff/home',
  SELLER: '/seller/dashboard',
  BUYER: '/buyer/home',
}

const AREA_BY_SEGMENT: Record<string, AppRole> = {
  admin: 'ADMIN',
  staff: 'STAFF',
  seller: 'SELLER',
  buyer: 'BUYER',
  auction: 'BUYER',
  cart: 'BUYER',
}

// Các trang /buyer/* mà Seller vẫn dùng được (router không chặn Seller ở đây)
const SELLER_SHARED_PATH = /^\/buyer\/(profile|products)(\/|$)/i

/** Không có role nào khớp thì coi là Buyer, giống hành vi trước đây. */
export function getPrimaryRole(roles: string[] = []): AppRole {
  const normalized = roles.map((role) => role.toUpperCase())
  return ROLE_PRIORITY.find((role) => normalized.includes(role)) ?? 'BUYER'
}

export function getRoleHome(roles: string[] = []): string {
  return ROLE_HOME[getPrimaryRole(roles)]
}

/** Staff và Admin chỉ dùng console của mình, không dùng trang Buyer/Seller. */
export function isConsoleRole(role: AppRole): boolean {
  return role === 'ADMIN' || role === 'STAFF'
}

function canOpenPath(role: AppRole, path: string): boolean {
  const pathname = path.split(/[?#]/)[0]
  // react-router so khớp không phân biệt hoa thường nên ở đây cũng vậy
  const area = AREA_BY_SEGMENT[pathname.split('/')[1]?.toLowerCase() ?? '']
  if (isConsoleRole(role)) return area === role
  if (!area) return true
  return area === role || (role === 'SELLER' && SELLER_SHARED_PATH.test(pathname))
}

/**
 * Trang đích sau đăng nhập: chỉ dùng `from` đã lưu nếu nó thuộc khu vực của role, còn lại về trang chủ của role.
 * Với Staff còn xét nhóm: `from` là trang người đăng xuất trước đang mở (vd REVIEW) mà tài khoản mới (vd FINANCE)
 * không thuộc nhóm đó thì về trang chủ Staff.
 */
export function resolveLoginRedirect(user: Pick<User, 'roles' | 'permissions' | 'staff_groups'>, from?: unknown): string {
  const roles = user.roles ?? []
  const home = getRoleHome(roles)
  if (typeof from !== 'string' || !/^\/(?![/\\])/.test(from)) return home
  const role = getPrimaryRole(roles)
  if (!canOpenPath(role, from)) return home
  return role === 'STAFF' && !canOpenStaffPath(user, from) ? home : from
}
