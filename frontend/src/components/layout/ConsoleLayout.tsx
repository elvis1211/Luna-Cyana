import { useState } from 'react'
import type { FormEvent } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { Logo } from '../common/Logo'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole } from '../../utils/roles'
import { canViewReviewQueue } from '../../utils/permissions'
import { STAFF_REVIEW_PATH, STAFF_REVIEW_PREFIX } from '../../utils/staffPaths'

interface SidebarItem { label: string; to: string; icon: string; /** Tiền tố đường dẫn cũng tô sáng mục này (vd. trang chi tiết) */ activePrefix?: string; /** Chỉ hiện khi đủ quyền */ reviewOnly?: boolean }

const STAFF_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/staff/home', icon: 'grid_view' },
  { label: 'Hàng đợi chung', to: STAFF_REVIEW_PATH, icon: 'format_list_bulleted', activePrefix: STAFF_REVIEW_PREFIX, reviewOnly: true },
]

const ADMIN_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: 'grid_view' },
  { label: 'Tạo nhân viên', to: '/admin/staff/new', icon: 'person_add' },
]

function initials(name: string | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0]
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return `${first}${last}`.toUpperCase()
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const role = getPrimaryRole(user?.roles)
  const items = (role === 'ADMIN' ? ADMIN_ITEMS : STAFF_ITEMS).filter((item) => !item.reviewOnly || canViewReviewQueue(user))
  const { pathname } = useLocation()
  return (
    <>
      <nav aria-label="Console" className="flex flex-col gap-1 py-4">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `relative flex items-center gap-3 px-6 py-3 text-sm font-semibold transition ${
                isActive || (item.activePrefix && pathname.startsWith(`${item.activePrefix}/`))
                  ? 'bg-amber-300/10 text-amber-300 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-amber-300 before:shadow-[0_0_10px_rgb(116_220_229/0.6)]'
                  : 'text-stone-300 hover:bg-white/[0.03] hover:text-stone-50'
              }`
            }
          >
            <Icon name={item.icon} className="text-xl" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto p-4">
        <div className="rounded-lg border border-white/5 bg-[#03111c]/70 p-3">
          <p className="truncate text-xs font-bold text-stone-100">{role === 'ADMIN' ? 'Quản trị viên' : canViewReviewQueue(user) ? 'Nhân viên kiểm duyệt' : 'Nhân viên'}</p>
          <p className="truncate text-[0.6875rem] text-stone-500">{user?.user_mail}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-2 flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left text-xs text-stone-400 transition hover:text-red-400"
          >
            <Icon name="logout" className="text-base" />
            Đăng xuất
          </button>
        </div>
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
        placeholder="Tìm theo tên sản phẩm…"
        className="h-9 w-full rounded-lg border border-white/5 bg-[#061b2a] pl-9 pr-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none"
      />
    </form>
  )
}

function TopBar() {
  const { user } = useAuth()
  const isStaff = getPrimaryRole(user?.roles) !== 'ADMIN' && canViewReviewQueue(user)
  return (
    <div className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-6 border-b border-white/5 bg-[#03111c]/90 px-8 backdrop-blur lg:flex">
      {isStaff ? <ConsoleSearch /> : <span />}
      <div className="flex items-center gap-4">
        <span className="grid size-9 place-items-center rounded-full text-stone-400" title="Thông báo">
          <Icon name="notifications" className="text-xl" />
        </span>
        <span className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-full border border-amber-300/40 bg-amber-300/10 text-[0.6875rem] font-bold text-amber-300">
            {initials(user?.user_name)}
          </span>
          <span className="max-w-48 truncate text-sm font-bold text-stone-100">{user?.user_name}</span>
        </span>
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
        <div className="flex h-16 items-center border-b border-white/5 px-6">
          <Logo />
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
