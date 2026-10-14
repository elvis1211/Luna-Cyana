import { Link } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { Logo } from '../common/Logo'

export function Navbar() {
  const { user, loading, logout } = useAuth()
  const navLink = 'rounded-sm px-2 py-1 text-xs font-semibold uppercase tracking-wider text-stone-300 transition hover:text-amber-300'
  return (
    <header className="sticky top-0 z-20 bg-neutral-900/90 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-6 px-6 lg:px-16">
        <Logo />
        <nav className="hidden items-center gap-6 md:flex">
          <Link to="/" className="rounded-sm bg-amber-400 px-2 py-1 text-xs font-semibold uppercase tracking-wider text-yellow-900">
            Home
          </Link>
          <a href="#sessions" className={navLink}>Auction</a>
          <a href="#featured" className={navLink}>Featured items</a>
          {/* TODO: chưa có section "How it works" */}
          <a href="#results" className={navLink}>Results</a>
        </nav>
        <div className="flex items-center gap-2">
          {loading ? null : user ? (
            <>
              <span className="hidden text-xs font-semibold tracking-wide text-stone-300 sm:inline">
                {user.user_name}
              </span>
              <button
                onClick={() => void logout()}
                className="rounded-xs bg-zinc-800 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-stone-200 transition hover:bg-zinc-700"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className={navLink}>Login</Link>
              <Link
                to="/register"
                className="rounded-xs bg-amber-400 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-yellow-900 transition hover:bg-amber-300"
              >
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
