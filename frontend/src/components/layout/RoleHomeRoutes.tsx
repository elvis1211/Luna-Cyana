import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole, getRoleHome, isConsoleRole } from '../../utils/roles'
import type { AppRole } from '../../utils/roles'
import { Splash } from '../common/Splash'
import { GuestHomePage } from '../../pages/guest/GuestHomePage'
import { ForbiddenPage } from '../../pages/system/ForbiddenPage'
import { consoleSessionEmail } from '../../utils/authMemory'
import { INTERNAL_LOGIN } from '../auth/authData'

/** Send each signed-in user to their own homepage. Guests see the buyer storefront. */
export function RoleHomeRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (!user) return <GuestHomePage />

  return <Navigate to={getRoleHome(user.roles)} replace />
}

export function RoleGuard({ role, children }: { role: AppRole; children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Splash />

  if (!user) {
    const from = `${location.pathname}${location.search}${location.hash}`
    // Console Staff/Admin dùng cổng nội bộ; còn nhớ phiên console cũ (chưa bấm Đăng xuất) => phiên đã hết hạn
    if (isConsoleRole(role)) return <Navigate to={INTERNAL_LOGIN} replace state={{ from, expired: !!consoleSessionEmail() }} />
    return <Navigate to="/login" replace state={{ from }} />
  }

  // Sai vai trò: báo rõ 403 thay vì lặng lẽ chuyển trang
  if (getPrimaryRole(user.roles) !== role) return <ForbiddenPage required={role} />

  return children
}

/** Trang Buyer/Seller không gắn RoleGuard (khách và Seller vẫn mở được): chỉ đẩy Staff/Admin về console. */
export function BlockConsoleRoles({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Splash />

  if (user && isConsoleRole(getPrimaryRole(user.roles))) return <Navigate to={getRoleHome(user.roles)} replace />

  return children
}
