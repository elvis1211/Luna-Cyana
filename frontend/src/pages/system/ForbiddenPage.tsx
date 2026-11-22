import { useNavigate } from 'react-router-dom'
import { ErrorScreen, ErrorShell } from '../../components/common/ErrorScreen'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole, getRoleHome, isConsoleRole } from '../../utils/roles'
import type { AppRole } from '../../utils/roles'

const ROLE_NAME: Record<AppRole, string> = { ADMIN: 'Quản trị viên', STAFF: 'Nhân viên', SELLER: 'Người bán', BUYER: 'Người mua' }

/** 403: đã đăng nhập nhưng vai trò không được vào trang này (mỗi tài khoản đúng một vai trò, ACC-01). */
export function ForbiddenPage({ required }: { required: AppRole }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const current = getPrimaryRole(user?.roles)
  const home = user ? getRoleHome(user.roles) : '/'

  async function switchAccount() {
    await logout()
    navigate(isConsoleRole(required) ? '/noi-bo/dang-nhap' : '/login', { replace: true })
  }

  return (
    <ErrorShell>
      <ErrorScreen
        code="403"
        label="Truy cập bị từ chối"
        icon="lock"
        title="Bạn không có quyền vào trang này"
        actions={[
          { label: 'Về trang của tôi', icon: 'home', to: home, primary: true },
          { label: 'Đăng nhập tài khoản khác', icon: 'switch_account', onClick: () => void switchAccount() },
        ]}
      >
        Trang này dành cho tài khoản <b className="text-luna-text">{ROLE_NAME[required]}</b>
        {current && (
          <>
            , trong khi bạn đang đăng nhập với vai trò <b className="text-luna-text">{ROLE_NAME[current]}</b>
          </>
        )}
        . Mỗi tài khoản chỉ có một vai trò; muốn vừa mua vừa bán, hãy dùng hai email khác nhau.
      </ErrorScreen>
    </ErrorShell>
  )
}
