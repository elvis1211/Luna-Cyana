import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { Logo } from '../common/Logo'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole } from '../../utils/roles'
import { canManageAuctions, canViewReviewQueue, canViewWarehouse } from '../../utils/permissions'
import { STAFF_AUCTION_PATHS, STAFF_REVIEW_PATH, STAFF_REVIEW_PREFIX, STAFF_WAREHOUSE_PATHS } from '../../utils/staffPaths'

interface SidebarItem {
  label: string
  to: string
  icon: string
  /** Mục đang được chọn theo đường dẫn + query hiện tại */
  isActive: (pathname: string, search: URLSearchParams) => boolean
  /** Chỉ hiện khi đủ quyền REVIEW */
  reviewOnly?: boolean
  /** Chỉ hiện cho nhóm kho & vận hành */
  warehouseOnly?: boolean
  /** Chỉ hiện cho nhóm đấu giá */
  auctionOnly?: boolean
}

const HISTORY_PATH = `${STAFF_REVIEW_PREFIX}/history`
const inQueueArea = (pathname: string) =>
  (pathname === STAFF_REVIEW_PATH || pathname.startsWith(`${STAFF_REVIEW_PREFIX}/`)) && !pathname.startsWith(HISTORY_PATH)

const STAFF_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/staff/home', icon: 'space_dashboard', isActive: (p) => p === '/staff/home' },
  {
    label: 'Hàng đợi chung',
    to: STAFF_REVIEW_PATH,
    icon: 'inbox',
    reviewOnly: true,
    isActive: (p, q) => inQueueArea(p) && q.get('status') !== 'IN_PROGRESS',
  },
  {
    label: 'Đang xử lý',
    to: `${STAFF_REVIEW_PATH}?status=IN_PROGRESS`,
    icon: 'pending_actions',
    reviewOnly: true,
    isActive: (p, q) => p === STAFF_REVIEW_PATH && q.get('status') === 'IN_PROGRESS',
  },
  { label: 'Lịch sử duyệt', to: HISTORY_PATH, icon: 'history', reviewOnly: true, isActive: (p) => p.startsWith(HISTORY_PATH) },
  ...(
    [
      ['Đơn gửi kho', STAFF_WAREHOUSE_PATHS.consignments, 'inventory_2'],
      ['Nhận hàng', STAFF_WAREHOUSE_PATHS.inbound, 'move_to_inbox'],
      ['Xuất kho & Bàn giao', STAFF_WAREHOUSE_PATHS.outbound, 'local_shipping'],
      ['Hàng trả về', STAFF_WAREHOUSE_PATHS.returns, 'assignment_return'],
    ] as const
  ).map(([label, to, icon]) => ({ label, to, icon, warehouseOnly: true, isActive: (p: string) => p.startsWith(to) })),
  ...(
    [
      ['Hàng đợi ký gửi', STAFF_AUCTION_PATHS.consignments, 'inventory'],
      ['Xét duyệt & Đề xuất giá', STAFF_AUCTION_PATHS.pricing, 'price_check'],
      ['Danh sách phiên', STAFF_AUCTION_PATHS.sessions, 'gavel'],
      ['Lên lịch phiên', STAFF_AUCTION_PATHS.schedule, 'calendar_month'],
      ['Giám sát & Hủy phiên', STAFF_AUCTION_PATHS.monitor, 'emergency'],
    ] as const
  ).map(([label, to, icon]) => ({ label, to, icon, auctionOnly: true, isActive: (p: string) => p.startsWith(to) })),
]

const ADMIN_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: 'space_dashboard', isActive: (p) => p === '/admin/dashboard' },
  { label: 'Tạo nhân viên', to: '/admin/staff/new', icon: 'person_add', isActive: (p) => p.startsWith('/admin/staff') },
]

/** Nhãn vai trò dưới tên người dùng */
function roleLabel(user: ReturnType<typeof useAuth>['user']) {
  if (getPrimaryRole(user?.roles) === 'ADMIN') return 'Quản trị viên'
  if (canViewReviewQueue(user)) return 'Thẩm định & Kiểm duyệt'
  if (canManageAuctions(user)) return 'Định giá & Vận hành'
  return canViewWarehouse(user) ? 'Chuyên viên Kho & Logistics' : 'Nhân viên'
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const role = getPrimaryRole(user?.roles)
  const items = (role === 'ADMIN' ? ADMIN_ITEMS : STAFF_ITEMS).filter(
    (item) =>
      (!item.reviewOnly || canViewReviewQueue(user)) &&
      (!item.warehouseOnly || canViewWarehouse(user)) &&
      (!item.auctionOnly || canManageAuctions(user)),
  )
  const systemLabel = role === 'ADMIN' ? 'Hệ thống quản trị' : canViewReviewQueue(user) ? 'Hệ thống kiểm duyệt' : canViewWarehouse(user) ? 'Staff Ops · Kho & Vận hành' : canManageAuctions(user) ? 'Staff Ops · Đấu giá' : 'Hệ thống nhân viên'
  const { pathname, search } = useLocation()
  const query = new URLSearchParams(search)
  return (
    <>
      <nav aria-label="Console" className="flex flex-col gap-1 p-4">
        {items.map((item) => {
          const active = item.isActive(pathname, query)
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`relative flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition ${
                active
                  ? 'bg-amber-300/10 text-amber-300 before:absolute before:inset-y-1 before:-left-4 before:w-[3px] before:rounded-full before:bg-amber-300 before:shadow-[0_0_10px_rgb(116_220_229/0.6)]'
                  : 'text-stone-300 hover:bg-white/[0.03] hover:text-stone-50'
              }`}
            >
              <Icon name={item.icon} className="text-xl" />
              {item.label}
            </Link>
          )
        })}
      </nav>
      <div className="mt-auto border-t border-white/5 p-4">
        <p className="flex items-center gap-2 px-2 text-sm text-stone-300">
          <Icon name="verified_user" className="text-lg text-amber-300" />
          {systemLabel}
        </p>
        {/* Trên mobile thanh trên cùng bị ẩn nên đặt nút đăng xuất ở đây */}
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-3 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-stone-400 transition hover:text-red-400 lg:hidden"
        >
          <Icon name="logout" className="text-base" />
          Đăng xuất
        </button>
      </div>
    </>
  )
}

/** Ô tìm kiếm trên thanh trên cùng: Staff tìm theo mã phiên / tên sản phẩm trong hàng đợi chung. */
function ConsoleSearch() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `${STAFF_REVIEW_PATH}?q=${encodeURIComponent(q)}` : STAFF_REVIEW_PATH)
  }
  return (
    <form role="search" onSubmit={submit} className="relative w-full max-w-sm">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-stone-500" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        maxLength={100}
        aria-label="Tìm hồ sơ"
        placeholder="Tìm kiếm hồ sơ, sản phẩm…"
        className="h-9 w-full rounded-lg border border-white/5 bg-[#061b2a] pl-9 pr-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none"
      />
    </form>
  )
}

function TopBar() {
  const { user, logout } = useAuth()
  const isStaff = getPrimaryRole(user?.roles) !== 'ADMIN' && canViewReviewQueue(user)
  const name = user?.full_name || user?.user_name
  return (
    <div className="sticky top-0 z-20 hidden h-20 items-center justify-between gap-6 border-b border-white/5 bg-[#03111c]/90 px-8 backdrop-blur lg:flex">
      {isStaff ? <ConsoleSearch /> : <span />}
      <div className="flex items-center gap-5">
        <span className="grid size-9 place-items-center rounded-full text-stone-300" title="Thông báo">
          <Icon name="notifications" className="text-xl" />
        </span>
        <span aria-hidden className="h-8 w-px bg-white/10" />
        <span className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-amber-300 text-amber-950" title={name}>
            <Icon name="person" className="text-xl" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="max-w-56 truncate text-base font-bold leading-tight text-stone-50">{name}</span>
            <span className="text-xs text-stone-400">{roleLabel(user)}</span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Đăng xuất"
          title="Đăng xuất"
          className="grid size-9 place-items-center rounded-full text-stone-300 transition hover:bg-white/5 hover:text-red-400"
        >
          <Icon name="logout" className="text-xl" />
        </button>
      </div>
    </div>
  )
}

/** Khung chung của console Staff và Admin: sidebar cố định + thanh trên cùng trên desktop, menu thu gọn trên mobile. */
export function ConsoleLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  // Dashboard Admin nhiều số liệu nên được dùng thêm chiều ngang của màn hình lớn
  const { pathname } = useLocation()
  const width = pathname === '/admin/dashboard' ? 'max-w-[1560px]' : pathname.startsWith('/staff/') ? 'max-w-[1280px]' : 'max-w-[1120px]'
  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-white/5 bg-[#061b2a] lg:flex">
        <div className="flex h-20 items-center border-b border-white/5 px-6">
          <Logo size="sm" />
        </div>
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-20 border-b border-white/5 bg-[#061b2a] lg:hidden">
        <div className="flex h-16 items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Mở/đóng menu"
            aria-expanded={menuOpen}
            className="grid size-10 place-items-center rounded-full text-stone-300 transition hover:bg-white/5"
          >
            <Icon name={menuOpen ? 'close' : 'menu'} className="text-2xl" />
          </button>
          <Logo />
        </div>
        {menuOpen && (
          <div className="flex flex-col border-t border-white/5">
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </div>
        )}
      </header>

      <TopBar />

      <main className={`mx-auto flex w-full flex-col gap-8 px-4 py-8 sm:px-8 ${width}`}>
        <Outlet />
      </main>
    </div>
  )
}
