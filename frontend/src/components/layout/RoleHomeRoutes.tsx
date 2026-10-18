import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { Splash } from '../common/Splash'
import { GuestHomePage } from '../../pages/GuestHomePage'

function isSeller(roles: string[] = []) {
  return roles.some((role) => role.toUpperCase() === 'SELLER')
}

/** Send each signed-in user to their own homepage. Guests see the buyer storefront. */
export function RoleHomeRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (!user) return <GuestHomePage />

  return <Navigate to={isSeller(user.roles) ? '/seller/dashboard' : '/buyer/home'} replace />
}

export function RoleGuard({ role, children }: { role: 'BUYER' | 'SELLER'; children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Splash />

  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />
  }

  const hasRole = isSeller(user.roles) === (role === 'SELLER')
  if (!hasRole) return <Navigate to={role === 'SELLER' ? '/buyer/home' : '/seller/dashboard'} replace />

  return children
}
