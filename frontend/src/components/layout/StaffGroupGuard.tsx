import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import type { User } from '../../types/auth'
import { canHandleComplaints, canManageAuctions, canViewFinance, canViewReviewQueue, canViewWarehouse } from '../../utils/permissions'
import { Icon } from '../common/Icon'

type Check = (user: Pick<User, 'permissions' | 'staff_groups'> | null | undefined) => boolean

/** Khu vực trong console Staff và quyền cần có. Dùng cùng hàm với menu ConsoleLayout để route và menu luôn khớp. */
const STAFF_AREAS = {
  review: { name: 'Thẩm định & Kiểm duyệt (REVIEW)', check: canViewReviewQueue },
  warehouse: { name: 'Kho & Vận hành (OPERATIONS)', check: canViewWarehouse },
  auction: { name: 'Đấu giá (AUCTION)', check: canManageAuctions },
  finance: { name: 'Tài chính (FINANCE)', check: canViewFinance },
  support: { name: 'Chăm sóc khách hàng (SUPPORT)', check: canHandleComplaints },
} satisfies Record<string, { name: string; check: Check }>

export type StaffArea = keyof typeof STAFF_AREAS

/**
 * Chặn Staff mở trang của nhóm khác bằng URL. Chỉ là lớp tiện dụng ở frontend:
 * backend vẫn là nơi kiểm tra quyền thật sự cho từng API.
 */
export function StaffGroupGuard({ area, children }: { area: StaffArea; children: ReactNode }) {
  const { user } = useAuth()
  const { name, check } = STAFF_AREAS[area]
  if (check(user)) return children

  return (
    <section role="alert" className="mx-auto mt-10 flex max-w-xl flex-col items-center gap-4 rounded-xl border border-white/10 bg-luna-surface p-8 text-center">
      <Icon name="lock" className="text-4xl! text-luna-primary" />
      <h1 className="bm-ui-title text-2xl text-luna-text">Trang này dành cho nhóm khác</h1>
      <p className="text-sm leading-6 text-luna-body">
        Trang thuộc khu vực <b className="text-luna-text">{name}</b>. Tài khoản của bạn chưa được phân vào nhóm này.
        Liên hệ Admin nếu bạn cần quyền truy cập.
      </p>
      <Link to="/staff/home" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-luna-primary px-4 text-sm font-semibold text-luna-surface hover:bg-luna-primary-hover">
        <Icon name="space_dashboard" className="text-lg!" />Về bảng điều khiển
      </Link>
    </section>
  )
}
