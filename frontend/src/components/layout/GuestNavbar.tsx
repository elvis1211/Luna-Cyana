import { Link } from 'react-router-dom'

/** Header riêng cho trang khách (chưa đăng nhập). Sau khi đăng nhập vẫn dùng <Navbar /> cũ. */
export function GuestNavbar() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-stone-700/30 bg-neutral-950/95 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 md:px-10">
        <Link to="/" className="flex items-center gap-1 text-stone-200 transition-colors hover:text-amber-300">
          <span className="font-cinzel text-sm font-semibold uppercase tracking-[0.22em] md:text-base">
            NEXUS AUCTIONS
          </span>
          <span className="hidden pl-1 text-xs font-light tracking-[0.25em] text-stone-500 sm:inline">
            • EST. 2026
          </span>
        </Link>
        <nav className="flex items-center gap-7 sm:gap-8">
          <Link
            to="/login"
            className="text-sm uppercase tracking-[0.2em] text-stone-500 transition-colors hover:text-amber-300"
          >
            Sign In
          </Link>
          <Link
            to="/register"
            className="text-sm uppercase tracking-[0.2em] text-stone-300 transition-colors hover:text-amber-300"
          >
            Register
          </Link>
        </nav>
      </div>
    </header>
  )
}
