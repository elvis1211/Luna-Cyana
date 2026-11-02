import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole, getRoleHome, isConsoleRole } from '../../utils/roles'
import type { AppRole } from '../../utils/roles'
import { Splash } from '../common/Splash'
import { GuestHomePage } from '../../pages/GuestHomePage'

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
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />
  }

  if (getPrimaryRole(user.roles) !== role) return <Navigate to={getRoleHome(user.roles)} replace />

  return children
}

/** Trang Buyer/Seller không gắn RoleGuard (khách và Seller vẫn mở được): chỉ đẩy Staff/Admin về console. */
export function BlockConsoleRoles({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <Splash />

  if (user && isConsoleRole(getPrimaryRole(user.roles))) return <Navigate to={getRoleHome(user.roles)} replace />

  return children
}
