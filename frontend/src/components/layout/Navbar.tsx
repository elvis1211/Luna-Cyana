import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { Logo } from '../common/Logo'
import { Icon } from '../common/Icon'

// ─── shared helpers ──────────────────────────────────────────────────────────

interface NavItem { label: string; to: string }

function NavLink({ label, to }: NavItem) {
  const location = useLocation()
  const isHashLink = to.startsWith('#')
  const active = isHashLink
    ? location.hash === to
    : location.pathname === to || (to !== '/' && location.pathname.startsWith(`${to}/`))
  return (
    <Link
      to={to}
      className={`rounded-sm px-3 py-1.5 text-xs font-semibold uppercase tracking-tight transition ${
        active
          ? 'bg-amber-400 text-yellow-900'
          : 'text-stone-300 hover:text-amber-300'
      }`}
    >
      {label}
    </Link>
  )
}

function UserMenu({ isSeller }: { isSeller: boolean }) {
  const { user, logout } = useAuth()
  if (!user) return null
  return (
    <div className="flex items-center gap-2">
      <div className="relative">
        <img
          src={`https://ui-avatars.com/api/?name=${encodeURIComponent(user.user_name)}&size=32&background=292524&color=e7e5e4&bold=true`}
          alt={user.user_name}
          className="size-8 rounded-xl object-cover"
        />
        {isSeller && (
          <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full bg-amber-300 shadow-[0px_0px_0px_2px_rgba(19,19,19,1)]" />
        )}
      </div>
      <div className="flex flex-col">
        <span className="text-xs font-semibold leading-4 tracking-wider text-stone-200">
          {user.user_name}
        </span>
        {isSeller ? (
          <Link
            to="/seller/dashboard"
            className="text-xs font-normal leading-4 tracking-tight text-amber-300 transition hover:text-amber-200"
          >
            Seller
          </Link>
        ) : (
          <span className="text-xs font-normal leading-4 tracking-tight text-stone-400">
            Buyer
          </span>
        )}
      </div>
      <button
        onClick={() => void logout()}
        className="ml-2 rounded-xs bg-zinc-800 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-stone-200 transition hover:bg-zinc-700"
      >
        Logout
      </button>
    </div>
  )
}

function GuestActions() {
  return (
    <>
      <Link
        to="/login"
        className="rounded-sm px-2 py-1 text-xs font-semibold uppercase tracking-wider text-stone-300 transition hover:text-amber-300"
      >
        Login
      </Link>
      <Link
        to="/register"
        className="rounded-xs bg-amber-400 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-yellow-900 transition hover:bg-amber-300"
      >
        Register
      </Link>
    </>
  )
}

// ─── Buyer Navbar ─────────────────────────────────────────────────────────────

const BUYER_LINKS: NavItem[] = [
  { label: 'HOME', to: '/buyer/home' },
  { label: 'AUCTIONS', to: '#sessions' },
  { label: 'HISTORY', to: '#results' },
]

function BuyerNavbar() {
  const { user } = useAuth()

  return (
    <header className="sticky top-0 z-20 w-full bg-neutral-900/90 backdrop-blur-[6px]">
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between gap-6 px-16">
        {/* Logo */}
        <div className="flex w-56 shrink-0 items-center">
          <Logo />
        </div>

        {/* Nav links */}
        <nav className="flex items-center gap-4">
          {BUYER_LINKS.map((link) => (
            <NavLink key={link.label} {...link} />
          ))}
        </nav>

        {/* Right: balance + cart + bell + user */}
        <div className="flex shrink-0 items-center gap-4">
          {user ? (
            <>
              {/* Balance display */}
              <div className="flex flex-col items-end leading-none">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-stone-400">
                  Balance
                </span>
                <span className="text-sm font-bold text-amber-300">$12,500.00 USD</span>
              </div>

              {/* Cart icon */}
              <Link
                to="/buyer/cart"
                id="buyer-cart-btn"
                className="relative flex items-center justify-center p-1 text-stone-300 transition hover:text-amber-300"
                aria-label="Shopping cart"
              >
                <Icon name="shopping_cart" className="text-xl" />
              </Link>

              {/* Notification bell */}
              <button
                id="buyer-notif-btn"
                className="relative flex items-center justify-center p-1 text-stone-300 transition hover:text-amber-300"
                aria-label="Notifications"
              >
                <Icon name="notifications" className="text-xl" />
                <span className="absolute right-[3px] top-[1px] flex size-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
                  2
                </span>
              </button>

              <UserMenu isSeller={false} />
            </>
          ) : (
            <GuestActions />
          )}
        </div>
      </div>
    </header>
  )
}

// ─── Seller Navbar ────────────────────────────────────────────────────────────

const SELLER_LINKS: NavItem[] = [
  { label: 'HOME', to: '/seller/dashboard' },
  { label: 'INVENTORY', to: '#consignments' },
  { label: 'AUCTIONS', to: '#active-auctions' },
  { label: 'HISTORY', to: '#settlements' },
]

function SellerNavbar() {
  const { user } = useAuth()

  return (
    <header className="sticky top-0 z-20 w-full bg-neutral-900/90 backdrop-blur-[6px]">
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between gap-6 px-16">
        {/* Logo */}
        <div className="flex w-56 shrink-0 items-center">
          <Logo />
        </div>

        {/* Nav links */}
        <nav className="flex items-center gap-4">
          {SELLER_LINKS.map((link) => (
            <NavLink key={link.label} {...link} />
          ))}
        </nav>

        {/* Right: bell + user */}
        <div className="flex shrink-0 items-center gap-4">
          {user ? (
            <>
              {/* Notification bell */}
              <button
                id="seller-notif-btn"
                className="relative flex items-center justify-center p-1 text-stone-300 transition hover:text-amber-300"
                aria-label="Notifications"
              >
                <Icon name="notifications" className="text-xl" />
                <span className="absolute right-[7px] top-[4px] size-2 rounded-full bg-amber-300 shadow-[0px_0px_0px_2px_rgba(19,19,19,1)]" />
              </button>

              <UserMenu isSeller={true} />
            </>
          ) : (
            <GuestActions />
          )}
        </div>
      </div>
    </header>
  )
}

// ─── Main export: picks the right navbar ─────────────────────────────────────

export function Navbar() {
  const { user, loading } = useAuth()

  if (loading) return null

  const isSeller = user?.roles?.some(
    (r) => r.toUpperCase() === 'SELLER',
  )

  return isSeller ? <SellerNavbar /> : <BuyerNavbar />
}


