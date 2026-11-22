import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { LunaLogo } from '../guest/LunaUi'
import { NAV_LINKS } from '../guest/lunaHomeData'
import { useAuth } from '../../state/authStore'
import { getRoleHome } from '../../utils/roles'

const linkCls = ({ isActive }: { isActive: boolean }) =>
  `transition-colors duration-200 hover:text-luna-primary ${isActive ? 'text-luna-primary' : 'text-luna-body'}`

/**
 * Header cố định của các trang khách Luna Cyana (giữ nguyên giao diện của guest home ở mọi trang).
 * Sau khi đăng nhập vẫn dùng <Navbar /> cũ ở các trang buyer/seller.
 */
export function GuestNavbar() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  // Menu mobile nhớ nó được mở ở trang nào: đổi trang là tự đóng, không cần effect
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === pathname
  const setOpen = (fn: (v: boolean) => boolean) => setOpenAt(fn(open) ? pathname : null)

  return (
    <header className="fixed left-0 top-0 z-50 w-full border-b border-luna-line/60 bg-luna-surface/85 shadow-[0_12px_32px_-8px_rgb(1_21_36/0.75)] backdrop-blur-md">
      <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-12">
        <LunaLogo />
        <nav aria-label="Điều hướng chính" className="hidden items-center gap-6 text-sm font-medium lg:flex">
          {NAV_LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'} className={linkCls}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          {user ? (
            // Đã đăng nhập (vd. buyer bấm "Mua trên sàn"/"Danh mục"): thay Đăng nhập/Đăng ký bằng nút về tài khoản
            <Link
              to={getRoleHome(user.roles)}
              className="inline-flex items-center gap-2 rounded-full bg-luna-primary px-4 py-2 text-xs font-semibold uppercase tracking-wider text-luna-on-primary shadow-[0_0_16px_rgb(116_220_229/0.35)] transition-colors hover:bg-luna-primary-hover"
            >
              <Icon name="account_circle" className="text-lg" />
              <span className="hidden sm:inline">Tài khoản</span>
            </Link>
          ) : (<>
          <Link
            to="/tim-kiem"
            aria-label="Tìm kiếm"
            title="Tìm kiếm"
            className="flex size-9 items-center justify-center rounded-full text-luna-body transition-colors hover:text-luna-primary"
          >
            <Icon name="search" className="text-xl" />
          </Link>
          <Link
            to="/login"
            aria-label="Đăng nhập"
            className="flex size-9 items-center justify-center rounded-full border border-luna-line text-luna-body transition-colors hover:text-luna-primary sm:size-auto sm:border-0 sm:px-3 sm:py-1.5"
          >
            {/* Bọc span: .material-symbols-outlined đặt display ngoài @layer nên sm:hidden đặt thẳng lên Icon không ăn */}
            <span className="flex sm:hidden"><Icon name="login" className="text-lg" /></span>
            <span className="hidden text-xs uppercase tracking-wider sm:inline">Đăng nhập</span>
          </Link>
          <Link
            to="/register"
            className="inline-flex items-center justify-center rounded-full bg-luna-primary px-4 py-2 text-xs font-semibold uppercase tracking-wider text-luna-on-primary shadow-[0_0_16px_rgb(116_220_229/0.35)] transition-colors hover:bg-luna-primary-hover"
          >
            Đăng ký
          </Link>
          </>)}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="luna-mobile-nav"
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setOpen((v) => !v)}
            className="flex size-9 items-center justify-center rounded-full border border-luna-line text-luna-body transition-colors hover:text-luna-primary lg:hidden"
          >
            <Icon name={open ? 'close' : 'menu'} className="text-xl" />
          </button>
        </div>
      </div>
      {open && (
        <nav id="luna-mobile-nav" aria-label="Điều hướng chính" className="border-t border-luna-line/60 bg-luna-surface/95 px-4 py-3 lg:hidden">
          <ul className="mx-auto flex max-w-7xl flex-col">
            {NAV_LINKS.map((l) => (
              <li key={l.to}>
                <NavLink
                  to={l.to}
                  end={l.to === '/'}
                  className={({ isActive }) =>
                    `block rounded-luna-sm px-3 py-3 text-sm font-medium transition-colors hover:bg-luna-elevated ${isActive ? 'text-luna-primary' : 'text-luna-body'}`
                  }
                >
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  )
}
