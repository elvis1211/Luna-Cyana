import { Link } from 'react-router-dom'
import { Lantern } from '../common/Lantern'

/** Header riêng cho trang khách (chưa đăng nhập). Sau khi đăng nhập vẫn dùng <Navbar /> cũ. */
export function GuestNavbar() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-amber-300/15 bg-neutral-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-5 md:px-10">
        <Link to="/" className="group flex items-center gap-2.5 text-amber-300 transition-colors hover:text-amber-200">
          <Lantern className="h-11 w-auto" />
          <span className="flex flex-col">
            <span className="font-brush text-2xl leading-none whitespace-nowrap sm:text-[1.75rem]">Nexus<span className="hidden sm:inline"> Auctions</span></span>
            <span className="hidden font-hand text-sm leading-tight text-stone-400 sm:block">Est. 2026</span>
          </span>
        </Link>
        <nav className="flex items-center gap-3 sm:gap-5">
          <Link to="/login" className="whitespace-nowrap font-hand text-lg text-stone-200 transition-colors hover:text-amber-300">
            Sign In
          </Link>
          <Link to="/register" className="nx-ghost whitespace-nowrap px-4 py-1.5">
            Register
          </Link>
        </nav>
      </div>
    </header>
  )
}
