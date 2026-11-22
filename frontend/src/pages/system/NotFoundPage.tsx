import { useLocation } from 'react-router-dom'
import { ErrorScreen, ErrorShell } from '../../components/common/ErrorScreen'
import { useAuth } from '../../state/authStore'
import { getRoleHome } from '../../utils/roles'

/** 404: trong console Staff/Admin chỉ hiện khối nội dung (đã có layout), ngoài console là trang đứng riêng. */
export function NotFoundPage() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const inConsole = pathname.startsWith('/staff') || pathname.startsWith('/admin')
  const home = user ? getRoleHome(user.roles) : '/'

  const screen = (
    <ErrorScreen
      code="404"
      label="Không tìm thấy"
      icon="hourglass_disabled"
      title="Trang hoặc hiện vật không tồn tại"
      actions={
        inConsole
          ? [{ label: 'Về bảng điều khiển', icon: 'space_dashboard', to: home, primary: true }]
          : [
              { label: 'Về sảnh đấu giá', icon: 'gavel', to: '/dau-gia', primary: true },
              { label: 'Tìm kiếm hiện vật', icon: 'search', to: '/tim-kiem' },
            ]
      }
    >
      {inConsole
        ? 'Đường dẫn không đúng hoặc mục này đã bị xoá. Kiểm tra lại đường dẫn hoặc quay về bảng điều khiển.'
        : 'Đường dẫn có thể đã hết hiệu lực sau khi phiên kết thúc, hoặc hiện vật đã được gỡ niêm yết. Bạn có thể tìm hiện vật khác hoặc quay lại sảnh đấu giá.'}
    </ErrorScreen>
  )

  return inConsole ? screen : <ErrorShell>{screen}</ErrorShell>
}
