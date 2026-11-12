import { Link } from 'react-router-dom'
import { Logo } from '../common/Logo'

/** Header riêng cho trang khách (chưa đăng nhập). Sau khi đăng nhập vẫn dùng <Navbar />. */
export function GuestNavbar() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/5 bg-[#03111c]/85 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-5 md:px-10">
        <Logo />
        <nav className="flex items-center gap-3 sm:gap-5">
          <Link to="/login" className="whitespace-nowrap text-sm font-semibold text-stone-200 transition-colors hover:text-amber-300">
            Đăng nhập
          </Link>
          <Link to="/register" className="nx-ghost whitespace-nowrap px-4 py-1.5">
            Đăng ký
          </Link>
        </nav>
      </div>
    </header>
  )
}
