import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { authService } from '../services/authService'
import type { User, LoginPayload } from '../types/auth'
import { setConsoleSessionEmail } from '../utils/authMemory'
import { getPrimaryRole, isConsoleRole } from '../utils/roles'

interface AuthContextValue {
  user: User | null
  loading: boolean
  /** Trả về user đầy đủ (có permissions) để màn đăng nhập quyết định bước tiếp theo */
  login: (payload: LoginPayload) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Tải trang -> hỏi BE xem cookie còn phiên đăng nhập không (GET /auth/me)
  useEffect(() => {
    let alive = true
    authService
      .me()
      .then((u) => alive && setUser(u))
      .catch(() => {
        /* chưa đăng nhập — bình thường */
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await authService.login(payload)
    // /login chưa trả permissions -> lấy thêm từ /me, lỗi thì dùng tạm user của /login
    const full = await authService.me().catch(() => res.user)
    // Ghi nhớ phiên Staff/Admin: lần sau bị đẩy ra màn đăng nhập mà chưa bấm Đăng xuất => báo "phiên hết hạn"
    setConsoleSessionEmail(isConsoleRole(getPrimaryRole(full.roles)) ? full.user_mail : null)
    setUser(full)
    return full
  }, [])

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } catch {
      /* dù lỗi vẫn xoá trạng thái phía FE */
    }
    setConsoleSessionEmail(null)
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
