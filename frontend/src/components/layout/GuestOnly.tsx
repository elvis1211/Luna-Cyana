import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { resolveLoginRedirect } from '../../utils/roles'
import { Splash } from '../common/Splash'

/** Các trang chỉ dành cho khách (login, register, OTP...). Đã đăng nhập thì đẩy về trang trước đó (nếu thuộc role đó) / Home. */
export function GuestOnly() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Splash />
  if (user) {
    const from = (location.state as { from?: unknown } | null)?.from
    return <Navigate to={resolveLoginRedirect(user.roles, from)} replace />
  }
  return <Outlet />
}
