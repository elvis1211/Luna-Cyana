import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { Splash } from '../common/Splash'

/** Các trang chỉ dành cho khách (login, register, OTP...). Đã đăng nhập thì đẩy về trang trước đó / Home. */
export function GuestOnly() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Splash />
  if (user) {
    const roleHome = user.roles?.some((role) => role.toUpperCase() === 'SELLER')
      ? '/seller/dashboard'
      : '/buyer/home'
    const from = (location.state as { from?: string } | null)?.from ?? roleHome
    return <Navigate to={from} replace />
  }
  return <Outlet />
}
