import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { Logo } from '../common/Logo'
import { useBalanceHidden, MASKED_AMOUNT } from '../../hooks/useBalanceHidden'
import { BalanceToggle } from '../common/BalanceToggle'
import { FEATURES } from '../../utils/constants'
import { Icon } from '../common/Icon'
import { getPaymentOptions } from '../../services/paymentService'
import { getPrimaryRole, isConsoleRole } from '../../utils/roles'
import type { AppRole } from '../../utils/roles'
import { STAFF_REVIEW_PATH, STAFF_REVIEW_PREFIX } from '../../utils/staffPaths'

// ─── Types & link config ─────────────────────────────────────────────────────

interface NavItem { label: string; to: string; /** Tiền tố đường dẫn cũng tính là active (vd. trang chi tiết) */ match?: string }

const BUYER_LINKS: NavItem[] = [
  { label: 'Trang chủ', to: '/buyer/home' },
  { label: 'Đấu giá', to: '/buyer/auctions' },
  { label: 'Lịch sử', to: '/buyer/history' },
]

const SELLER_LINKS: NavItem[] = [
  { label: 'Tổng quan', to: '/seller/dashboard' },
  { label: 'Kho', to: '/seller/inventory' },
  { label: 'Ký gửi', to: '/seller/consignments' },
  { label: 'Phiên đấu giá', to: '/seller/auctions' },
  { label: 'Lịch sử', to: '#settlements' },
]

const STAFF_LINKS: NavItem[] = [
  { label: 'Dashboard', to: '/staff/home' },
  { label: 'Hàng đợi chung', to: STAFF_REVIEW_PATH, match: STAFF_REVIEW_PREFIX },
]

const ADMIN_LINKS: NavItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard' },
  { label: 'Tạo nhân viên', to: '/admin/staff/new' },
]

const ROLE_LABEL: Record<AppRole, string> = { ADMIN: 'Quản trị viên', STAFF: 'Nhân viên', SELLER: 'Người bán', BUYER: 'Người mua' }

function useIsActive(to: string, match: string = to) {
  const location = useLocation()
  return to.startsWith('#')
    ? location.hash === to
    : location.pathname === to || (match !== '/' && location.pathname.startsWith(`${match}/`))
}

// ─── Nav links ───────────────────────────────────────────────────────────────

/** Desktop: chữ + gạch chân vàng ở đáy header khi active */
function DesktopLink({ label, to, match }: NavItem) {
  const active = useIsActive(to, match)
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`relative flex h-full items-center px-4 font-hand text-xl transition-colors ${active ? 'text-luna-primary' : 'text-luna-body hover:text-luna-primary-soft'
        }`}
    >
      {label}
      <span
        className={`nx-stroke absolute inset-x-3 bottom-3 !h-1 origin-center !bg-luna-primary transition-transform duration-300 ${active ? 'scale-x-100' : 'scale-x-0'
          }`}
      />
    </Link>
  )
}

/** Mobile: link dạng dòng, có chấm vàng khi active */
function MobileLink({ label, to, match, onClick }: NavItem & { onClick: () => void }) {
  const active = useIsActive(to, match)
  return (
    <Link
      to={to}
      onClick={onClick}
      className={`flex items-center justify-between px-4 py-3 font-hand text-xl transition ${active ? 'bg-luna-primary/10 text-luna-primary' : 'text-luna-body hover:bg-white/5'
        }`}
    >
      {label}
      {active && <span className="size-1.5 rounded-full bg-luna-primary" />}
    </Link>
  )
}

// ─── Small building blocks ───────────────────────────────────────────────────

function IconButton({
  id,
  label,
  icon,
  badge,
  dot,
  onClick,
}: {
  id: string
  label: string
  icon: string
  badge?: number
  dot?: boolean
  onClick?: () => void
}) {
  return (
    <button
      id={id}
      onClick={onClick}
      aria-label={label}
      className="relative grid size-10 place-items-center rounded-full text-luna-body transition hover:bg-white/5 hover:text-luna-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-luna-primary/60"
    >
      <Icon name={icon} className="text-[22px]" />
      {badge ? (
        <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-luna-danger px-1 text-xs font-bold leading-4 text-luna-on-primary ring-2 ring-luna-surface">
          {badge}
        </span>
      ) : null}
      {dot && (
        <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-luna-primary ring-2 ring-luna-surface" />
      )}
    </button>
  )
}

function BalanceChip() {
  const { user } = useAuth()
  const userId = user?.user_id
  const [wallet, setWallet] = useState<{ userId: number | string; balance: number } | null>(null)
  useEffect(() => {
    if (userId == null) return
    let active = true
    let revision = 0
    const refresh = () => {
      const current = ++revision
      void getPaymentOptions().then(options => {
        if (active && current === revision) setWallet({ userId, balance: options.walletBalance })
      }).catch(() => { if (active && current === revision) setWallet(null) })
    }
    refresh()
    window.addEventListener('nexus:wallet-changed', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.removeEventListener('nexus:wallet-changed', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [userId])
  const { hidden } = useBalanceHidden()
  return (
    <div className="hidden items-center border border-luna-primary/30 bg-luna-surface/70 pr-1 transition hover:bg-luna-primary/10 md:flex">
    <Link
      to="/buyer/wallet"
      aria-label="Ví của tôi / Nạp tiền"
      title="Ví của tôi / Nạp tiền"
      className="flex items-center gap-2.5 rounded-full py-1.5 pl-2 pr-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-luna-primary/60"
    >
      <span className="grid size-7 place-items-center rounded-full bg-luna-primary/15 text-luna-primary">
        <Icon name="account_balance_wallet" className="text-base" />
      </span>
      <div className="flex flex-col leading-none">
        <span className="font-hand text-sm text-luna-body">
          Số dư
        </span>
        <span className="mt-1 text-sm font-bold tabular-nums text-luna-primary">
          {hidden ? MASKED_AMOUNT : wallet?.userId === userId ? wallet?.balance.toLocaleString('en-US') : '—'}{' '}
          <span className="text-xs font-medium text-luna-muted">VND</span>
        </span>
      </div>
    </Link>
    <BalanceToggle />
    </div>
  )
}

function Avatar({ name }: { name: string }) {
  return (
    <div className="relative shrink-0">
      <img
        src={`https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&size=72&background=292524&color=fcd34d&bold=true`}
        alt={name}
        className="size-9 rounded-full object-cover ring-1 ring-white/10"
      />
    </div>
  )
}

// ─── User dropdown ───────────────────────────────────────────────────────────

function UserMenu({ role }: { role: AppRole }) {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Đóng khi click ra ngoài hoặc nhấn Esc
  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) return null

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2 transition hover:bg-white/5 lg:pr-3 ${open ? 'bg-white/5' : ''
          }`}
      >
        <Avatar name={user.user_name} />
        <div className="hidden flex-col text-left leading-tight lg:flex">
          <span className="max-w-32 truncate text-sm font-semibold text-luna-text">
            {user.user_name}
          </span>
          <span className="text-xs font-medium text-luna-muted">
            {ROLE_LABEL[role]}
          </span>
        </div>
        <Icon
          name="expand_more"
          className={`hidden text-lg text-luna-muted transition-transform lg:block ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-3 w-64 overflow-hidden rounded-xl border border-white/10 bg-luna-surface shadow-2xl shadow-black/60"
        >
          <div className="flex items-center gap-3 border-b border-white/5 px-4 py-4">
            <Avatar name={user.user_name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-luna-text">{user.user_name}</p>
              <p className="truncate text-xs text-luna-muted">{user.user_mail}</p>
            </div>
          </div>

          <div className="p-1.5">
            {!isConsoleRole(role) && (
              <Link
                to="/buyer/profile"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-luna-body transition hover:bg-white/5 hover:text-luna-primary"
              >
                <Icon name="person" className="text-lg" />
                Hồ sơ
              </Link>
            )}
            {!isConsoleRole(role) && (
              <Link
                to="/buyer/addresses"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-luna-body transition hover:bg-white/5 hover:text-luna-primary"
              >
                <Icon name="location_on" className="text-lg" />
                Sổ địa chỉ
              </Link>
            )}
            {role === 'SELLER' && (
              <Link
                to="/seller/dashboard"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-luna-body transition hover:bg-white/5 hover:text-luna-primary"
              >
                <Icon name="dashboard" className="text-lg" />
                Tổng quan
              </Link>
            )}
            <button
              role="menuitem"
              onClick={() => void logout()}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-luna-body transition hover:bg-luna-danger/10 hover:text-luna-danger"
            >
              <Icon name="logout" className="text-lg" />
              Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function GuestActions() {
  return (
    <div className="flex items-center gap-2">
      <Link
        to="/login"
        className="px-4 py-2 font-hand text-lg text-luna-text transition hover:text-luna-primary"
      >
        Đăng nhập
      </Link>
      <Link
        to="/register"
        className="nx-gold rounded-full bg-luna-primary px-5 py-2 text-xs font-semibold uppercase tracking-wider text-luna-on-primary shadow-lg shadow-luna-primary/10 transition hover:bg-luna-primary-hover"
      >
        Đăng ký
      </Link>
    </div>
  )
}

// ─── Shared shell (dùng cho cả Buyer & Seller) ───────────────────────────────

function Shell({
  links,
  actions,
  guestActions,
  loggedIn,
  sellerHeader = false,
}: {
  links: NavItem[]
  actions: React.ReactNode
  guestActions: React.ReactNode
  loggedIn: boolean
  sellerHeader?: boolean
}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const close = () => setMobileOpen(false)

  return (
    <header className="sticky top-0 z-20 w-full border-b border-luna-primary/15 bg-luna-bg/88 backdrop-blur-md">
      <div className="relative mx-auto flex h-20 max-w-[1280px] items-center gap-4 px-4 sm:px-8 lg:px-16">
        {/* Mobile toggle */}
        <button
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Mở/đóng menu"
          aria-expanded={mobileOpen}
          className="grid size-10 place-items-center rounded-full text-luna-body transition hover:bg-white/5 md:hidden"
        >
          <Icon name={mobileOpen ? 'close' : 'menu'} className="text-2xl" />
        </button>

        <Logo />

        {/* Desktop nav */}
        <nav className={`hidden h-full items-stretch md:flex ${sellerHeader ? 'absolute left-1/2 -translate-x-1/2' : 'ml-6 min-w-0 flex-1 justify-center'}`}>
          {links.map((l) => (
            <DesktopLink key={l.label} {...l} />
          ))}
        </nav>

        {/* Right side */}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
          {loggedIn ? actions : guestActions}
        </div>
      </div>

      {/* Mobile panel */}
      {mobileOpen && (
        <nav className="border-t border-white/5 bg-luna-bg/98 px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {links.map((l) => (
              <MobileLink key={l.label} {...l} onClick={close} />
            ))}
          </div>
        </nav>
      )}
    </header>
  )
}

// ─── Buyer / Seller ──────────────────────────────────────────────────────────

function BuyerNavbar() {
  const { user } = useAuth()
  const navigate = useNavigate()
  return (
    <Shell
      links={BUYER_LINKS}
      loggedIn={!!user}
      guestActions={<GuestActions />}
      actions={
        <>
          <IconButton id="buyer-search-btn" label="Tìm kiếm" icon="search" onClick={() => navigate('/tim-kiem')} />
          <BalanceChip />
          {FEATURES.cart && <IconButton id="buyer-cart-btn" label="Giỏ hàng" icon="shopping_cart" onClick={() => navigate('/buyer/cart')} />}
          <IconButton id="buyer-notif-btn" label="Thông báo" icon="notifications" badge={2} />
          <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
          <UserMenu role="BUYER" />
        </>
      }
    />
  )
}

function SellerNavbar() {
  const { user } = useAuth()
  return (
    <Shell
      links={SELLER_LINKS}
      sellerHeader
      loggedIn={!!user}
      guestActions={<GuestActions />}
      actions={
        <>
          <IconButton id="seller-notif-btn" label="Thông báo" icon="notifications" dot />
          <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
          <UserMenu role="SELLER" />
        </>
      }
    />
  )
}

/** Console Staff/Admin: không có ví, giỏ hàng hay link Buyer/Seller. */
function ConsoleNavbar({ role }: { role: AppRole }) {
  return (
    <Shell
      links={role === 'ADMIN' ? ADMIN_LINKS : STAFF_LINKS}
      sellerHeader
      loggedIn
      guestActions={null}
      actions={<UserMenu role={role} />}
    />
  )
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function Navbar() {
  const { user, loading } = useAuth()
  if (loading) return null

  const role = getPrimaryRole(user?.roles)
  if (isConsoleRole(role)) return <ConsoleNavbar role={role} />
  return role === 'SELLER' ? <SellerNavbar /> : <BuyerNavbar />
}
