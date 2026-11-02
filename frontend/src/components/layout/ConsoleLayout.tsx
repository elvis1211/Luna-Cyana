import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { Logo } from '../common/Logo'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole } from '../../utils/roles'
import { STAFF_AUCTIONS_PREFIX, STAFF_REVIEW_PATH } from '../../utils/staffPaths'

interface SidebarItem { label: string; to: string; icon: string; /** Tiền tố đường dẫn cũng tô sáng mục này (vd. trang chi tiết) */ activePrefix?: string }

const STAFF_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/staff/home', icon: 'dashboard' },
  { label: 'Auction Review', to: STAFF_REVIEW_PATH, icon: 'gavel', activePrefix: STAFF_AUCTIONS_PREFIX },
]

const ADMIN_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: 'dashboard' },
  { label: 'Create Staff', to: '/admin/staff/new', icon: 'person_add' },
]

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const role = getPrimaryRole(user?.roles)
  const items = role === 'ADMIN' ? ADMIN_ITEMS : STAFF_ITEMS
  const { pathname } = useLocation()
  return (
    <>
      <nav aria-label="Console" className="flex flex-col gap-1 p-3">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive || (item.activePrefix && pathname.startsWith(`${item.activePrefix}/`))
                  ? 'bg-amber-300/10 text-amber-300'
                  : 'text-stone-300 hover:bg-white/5 hover:text-stone-100'
              }`
            }
          >
            <Icon name={item.icon} className="text-xl" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-white/5 p-3">
        <p className="truncate px-3 text-sm font-semibold text-stone-100">{user?.user_name}</p>
        <p className="truncate px-3 text-xs text-stone-400">{user?.user_mail}</p>
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-stone-300 transition hover:bg-red-500/10 hover:text-red-400"
        >
          <Icon name="logout" className="text-xl" />
          Logout
        </button>
      </div>
    </>
  )
}

/** Khung chung của console Staff và Admin: sidebar cố định trên desktop, menu thu gọn trên mobile. */
export function ConsoleLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  // Dashboard Admin nhiều số liệu nên được dùng thêm chiều ngang của màn hình lớn
  const wide = useLocation().pathname === '/admin/dashboard'
  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-amber-300/15 bg-neutral-950 lg:flex">
        <div className="flex h-20 items-center border-b border-white/5 px-6">
          <Logo subtitleClassName="text-amber-300" />
        </div>
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-20 border-b border-amber-300/15 bg-neutral-950 lg:hidden">
        <div className="flex h-16 items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            className="grid size-10 place-items-center rounded-full text-stone-300 transition hover:bg-white/5"
          >
            <Icon name={menuOpen ? 'close' : 'menu'} className="text-2xl" />
          </button>
          <Logo subtitleClassName="text-amber-300" />
        </div>
        {menuOpen && (
          <div className="flex flex-col border-t border-white/5">
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </div>
        )}
      </header>

      <main className={`mx-auto flex w-full flex-col gap-8 px-4 py-10 sm:px-8 ${wide ? 'max-w-[1560px]' : 'max-w-[1120px]'}`}>
        <Outlet />
      </main>
    </div>
  )
}
