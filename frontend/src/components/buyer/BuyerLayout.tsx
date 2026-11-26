import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { getWallet } from '../../services/walletService'
import type { BuyerWallet } from '../../services/walletService'
import { bidService } from '../../services/bidService'
import { cartService } from '../../services/cartService'
import { reloadProfile, useMyProfile } from '../../state/profileStore'
import type { BidSummary } from '../../types/bid'
import { useBalanceHidden, MASKED_AMOUNT } from '../../hooks/useBalanceHidden'
import { getPrimaryRole } from '../../utils/roles'
import { Icon } from '../common/Icon'
import { LunaLogo } from '../guest/LunaUi'
import { LunaFooter } from '../guest/LunaInfoSections'
import { money } from '../guest/lunaFormat'
import { BuyerShellContext, initials } from './buyerShell'
import { useSeenBadge } from './useSeenBadge'
import { CART_CHANGED } from './cart/cartData'
import { DIRECT_CART_CHANGED } from './directPay'
import { directOrderService } from '../../services/directOrderService'
import { formatReputation, reputationScore } from '../../utils/reputation'
import { LegalLinks } from '../legal/LegalLinks'

const SITE = 'LUNA CYANA'

/** Menu chính trên header. Bỏ "Danh mục" của thiết kế: trang Đấu giá và Mua trên sàn đã có lọc danh mục, link cũ dẫn ra trang khách */
const TOP_LINKS = [
  { label: 'Trang chủ', to: '/buyer/home' },
  { label: 'Đấu giá', to: '/buyer/auctions' },
  { label: 'Mua trên sàn', to: '/buyer/mua-tren-san' },
]

type SideItem = { label: string; icon: string; to: string; badge?: ReactNode; soon?: boolean }

/** Số dư hiển thị theo nút ẩn/hiện chung (đồng bộ với trang ví) */
function Balance({ value, className = '' }: { value: number | null | undefined; className?: string }) {
  const { hidden } = useBalanceHidden()
  return <span className={`luna-num ${className}`}>{hidden ? MASKED_AMOUNT : value == null ? '—' : money(value)}</span>
}

function Avatar({ name, src, size = 'md' }: { name: string; src?: string | null; size?: 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'size-11 text-base' : 'size-8 text-xs'
  return src ? (
    <img src={src} alt="" className={`${cls} shrink-0 rounded-full object-cover ring-1 ring-luna-primary/30`} />
  ) : (
    <span className={`${cls} grid shrink-0 place-items-center rounded-full bg-luna-elevated font-semibold text-luna-primary ring-1 ring-luna-primary/30`} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

function UserMenu({ name, email, rating, onLogout }: { name: string; email: string; rating: number | null; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const [openAt, setOpenAt] = useState(pathname)
  // Đổi trang thì menu tự đóng (so đường dẫn lúc mở, không cần effect)
  const isOpen = open && openAt === pathname

  useEffect(() => {
    if (!isOpen) return
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [isOpen])

  const item = 'flex items-center gap-3 rounded-luna-sm px-3 py-2 text-sm text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-primary'
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => { setOpen((v) => !v); setOpenAt(pathname) }}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-luna-elevated"
      >
        <Avatar name={name} />
        <span className="hidden max-w-32 truncate text-sm font-medium text-luna-text md:block">{name}</span>
        <Icon name="expand_more" className={`hidden text-lg text-luna-body transition-transform md:block ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-luna border border-luna-line bg-luna-card shadow-2xl">
          <div className="border-b border-luna-line px-4 py-3">
            <p className="truncate text-sm font-semibold text-luna-text">{name}</p>
            <p className="truncate text-xs text-luna-body">{email}</p>
            {rating != null && (
              <p className="mt-1 flex items-center gap-1 text-xs text-luna-primary">
                <Icon name="star" className="text-sm" /> Điểm uy tín <span className="luna-num font-semibold">{formatReputation(rating)}</span>
              </p>
            )}
          </div>
          <div className="flex flex-col p-1.5">
            <Link role="menuitem" to="/buyer/home" className={item}><Icon name="dashboard" className="text-lg" />Tổng quan</Link>
            <Link role="menuitem" to="/buyer/history" className={item}><Icon name="gavel" className="text-lg" />Lịch sử đặt giá</Link>
            <Link role="menuitem" to="/buyer/cart" className={item}><Icon name="shopping_bag" className="text-lg" />Giỏ đồ</Link>
            <Link role="menuitem" to="/buyer/wallet" className={item}><Icon name="account_balance_wallet" className="text-lg" />Ví của tôi</Link>
            <Link role="menuitem" to="/buyer/profile" className={item}><Icon name="manage_accounts" className="text-lg" />Hồ sơ & địa chỉ</Link>
            <button role="menuitem" type="button" onClick={onLogout} className={`${item} mt-1 border-t border-luna-line pt-2.5 hover:bg-luna-danger-fill hover:text-luna-danger`}>
              <Icon name="logout" className="text-lg" />Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function SideLink({ item, onNavigate }: { item: SideItem; onNavigate: () => void }) {
  if (item.soon) {
    return (
      <span className="flex cursor-not-allowed items-center justify-between rounded-luna-sm px-3.5 py-2.5 text-sm text-luna-muted" aria-disabled="true">
        <span className="flex min-w-0 items-center gap-3"><Icon name={item.icon} className="shrink-0 text-xl" /><span className="leading-snug">{item.label}</span></span>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-luna-elevated px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-luna-body">SẮP CÓ</span>
      </span>
    )
  }
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `relative flex items-center justify-between rounded-luna-sm px-3.5 py-2.5 text-sm transition-colors ${
          isActive
            ? 'bg-luna-primary/10 font-semibold text-luna-primary before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-luna-primary'
            : 'text-luna-body hover:bg-luna-elevated hover:text-luna-text'
        }`
      }
    >
      <span className="flex items-center gap-3"><Icon name={item.icon} className="text-xl" />{item.label}</span>
      {item.badge}
    </NavLink>
  )
}

/**
 * Khung chung của các trang Buyer theo thiết kế Luna Cyana: header (menu, số dư, tài khoản) + sidebar trái + footer.
 * Tải ví, tổng quan đặt giá và hồ sơ một lần rồi chia sẻ qua BuyerShellContext.
 */
export function BuyerLayout({ title, children }: { title: string; children: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [wallet, setWallet] = useState<BuyerWallet | null>(null)
  const [summary, setSummary] = useState<BidSummary | null>(null)
  // Hồ sơ dùng chung với trang Hồ sơ: sửa tên / đổi ảnh xong header và sidebar cập nhật ngay
  const profile = useMyProfile(user?.user_id)
  const [cartCount, setCartCount] = useState(0)
  const [directCount, setDirectCount] = useState(0)
  const [drawerAt, setDrawerAt] = useState<string | null>(null)
  const drawerOpen = drawerAt === pathname

  const load = useCallback(() => {
    getWallet().then(setWallet, () => setWallet(null))
    bidService.mySummary().then(setSummary, () => setSummary(null))
  }, [])
  // refresh() của trang con: tải lại cả hồ sơ (vd. sau khi sửa tên, sidebar cập nhật ngay)
  const refresh = useCallback(() => {
    load()
    void reloadProfile()
  }, [load])

  // Số lô trong giỏ: tải khi mở trang, cập nhật ngay khi trang Giỏ đồ báo thay đổi
  useEffect(() => {
    const fetchCount = () => { cartService.count().then((r) => setCartCount(r.total_items), () => {}) }
    const onChanged = (e: Event) => {
      const n = (e as CustomEvent<number | undefined>).detail
      if (typeof n === 'number') setCartCount(n)
      else fetchCount()
    }
    fetchCount()
    window.addEventListener(CART_CHANGED, onChanged)
    window.addEventListener('focus', fetchCount)
    return () => {
      window.removeEventListener(CART_CHANGED, onChanged)
      window.removeEventListener('focus', fetchCount)
    }
  }, [])

  // Số sản phẩm trong giỏ Mua trên sàn: tải khi mở trang, cập nhật khi thêm vào giỏ / sửa giỏ / đặt hàng
  useEffect(() => {
    const fetchDirect = () => { directOrderService.cart().then((c) => setDirectCount(c.item_count), () => {}) }
    const onChanged = (e: Event) => {
      const n = (e as CustomEvent<number | undefined>).detail
      if (typeof n === 'number') setDirectCount(n)
      else fetchDirect()
    }
    fetchDirect()
    window.addEventListener(DIRECT_CART_CHANGED, onChanged)
    window.addEventListener('focus', fetchDirect)
    return () => {
      window.removeEventListener(DIRECT_CART_CHANGED, onChanged)
      window.removeEventListener('focus', fetchDirect)
    }
  }, [])

  useEffect(() => {
    load()
    window.addEventListener('nexus:wallet-changed', load)
    window.addEventListener('focus', load)
    return () => {
      window.removeEventListener('nexus:wallet-changed', load)
      window.removeEventListener('focus', load)
    }
  }, [load])

  useEffect(() => {
    const prev = document.title
    document.title = `${title} | ${SITE}`
    return () => { document.title = prev }
  }, [title])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [pathname])

  const name = profile?.full_name || user?.full_name || user?.user_name || 'Tài khoản'
  const seller = getPrimaryRole(user?.roles) === 'SELLER'
  const reputation = reputationScore(profile, seller ? 'SELLER' : 'BUYER')
  const live = summary?.active ?? 0
  // Badge "Đơn mua": tắt sau khi đã mở trang Đơn mua, chỉ hiện lại khi có thêm đơn chờ thanh toán
  const ordersBadge = useSeenBadge(
    user ? `nexus.buyer.orders-seen.${user.user_id}` : null,
    summary ? summary.won_awaiting_payment : null,
    pathname.startsWith('/buyer/orders'),
  )

  const onLogout = useCallback(() => {
    void logout().then(() => navigate('/', { replace: true }))
  }, [logout, navigate])

  const shell = useMemo(() => ({ wallet, summary, profile, refresh }), [wallet, summary, profile, refresh])

  const main: SideItem[] = [
    { label: 'Tổng quan', icon: 'dashboard', to: '/buyer/home' },
    {
      label: 'Lịch sử đặt giá', icon: 'gavel', to: '/buyer/history',
      badge: live > 0 ? <span className="luna-num grid min-w-5 place-items-center rounded-full bg-luna-primary px-1.5 text-[11px] font-bold text-luna-on-primary">{live}</span> : undefined,
    },
    { label: 'Phiên đang theo dõi', icon: 'favorite', to: '/buyer/theo-doi' },
    {
      label: 'Ví của tôi', icon: 'account_balance_wallet', to: '/buyer/wallet',
      badge: <Balance value={wallet?.balance} className="text-xs text-luna-primary" />,
    },
    { label: 'Hồ sơ & địa chỉ', icon: 'badge', to: '/buyer/profile' },
    { label: 'Điểm uy tín', icon: 'workspace_premium', to: '/buyer/uy-tin' },
  ]
  const extra: SideItem[] = [
    {
      label: 'Giỏ lô đấu giá', icon: 'shopping_bag', to: '/buyer/cart',
      badge: cartCount > 0 ? <span className="luna-num grid min-w-5 place-items-center rounded-full bg-luna-primary px-1.5 text-[11px] font-bold text-luna-on-primary">{cartCount}</span> : undefined,
    },
    {
      label: 'Đơn đấu giá', icon: 'local_mall', to: '/buyer/orders',
      badge: ordersBadge > 0 ? <span className="luna-num grid min-w-5 place-items-center rounded-full bg-luna-danger px-1.5 text-[11px] font-bold text-luna-on-primary">{ordersBadge}</span> : undefined,
    },
    {
      label: 'Giỏ Mua trên sàn', icon: 'shopping_cart', to: '/buyer/gio-hang',
      badge: directCount > 0 ? <span className="luna-num grid min-w-5 place-items-center rounded-full bg-luna-primary px-1.5 text-[11px] font-bold text-luna-on-primary">{directCount}</span> : undefined,
    },
    { label: 'Đơn Mua trên sàn', icon: 'receipt_long', to: '/buyer/don-mua-tren-san' },
    { label: 'Yêu cầu trả hàng', icon: 'assignment_return', to: '/buyer/returns' },
  ]
  const help: SideItem[] = [
    { label: 'Hướng dẫn & trợ giúp', icon: 'help', to: '/huong-dan' },
    { label: 'Giới thiệu Luna Cyana', icon: 'info', to: '/gioi-thieu' },
  ]
  const closeDrawer = () => setDrawerAt(null)

  const sidebar = (
    <div className="flex h-full flex-col justify-between">
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mb-5 rounded-luna border border-luna-line bg-luna-elevated/60 p-4 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]">
          <div className="flex items-center gap-3">
            <Avatar name={name} src={profile?.avatar_url} size="lg" />
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-luna-text">{name}</h3>
              <span className="mt-0.5 inline-block rounded-full bg-luna-elevated px-2 py-0.5 text-[10px] font-semibold tracking-wider text-luna-primary">
                {seller ? 'NGƯỜI BÁN' : 'NGƯỜI MUA'}
              </span>
            </div>
          </div>
          {reputation != null && (
            <div className="mt-3 flex items-center justify-between rounded-luna-sm bg-luna-surface/60 px-3 py-2 text-xs">
              <span className="text-luna-body">Điểm uy tín</span>
              <span className="luna-num flex items-center gap-1 font-semibold text-luna-primary"><Icon name="star" className="text-sm" />{formatReputation(reputation)}</span>
            </div>
          )}
        </div>
        <nav aria-label="Tài khoản người mua" className="flex flex-col gap-1">
          {main.map((i) => <SideLink key={i.to} item={i} onNavigate={closeDrawer} />)}
          <p className="mt-4 px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-luna-muted">Giao dịch bổ sung</p>
          {extra.map((i) => <SideLink key={i.to} item={i} onNavigate={closeDrawer} />)}
          {seller && <SideLink item={{ label: 'Kênh người bán', icon: 'storefront', to: '/seller/dashboard' }} onNavigate={closeDrawer} />}
          <p className="mt-4 px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-luna-muted">Trợ giúp</p>
          {help.map((i) => <SideLink key={i.to} item={i} onNavigate={closeDrawer} />)}
          {/* Điều khoản / Chính sách mở ở tab mới */}
          <LegalLinks />
        </nav>
      </div>
      <div className="border-t border-luna-line bg-luna-bg/70 p-3">
        <button type="button" onClick={onLogout} className="flex w-full items-center gap-3 rounded-luna-sm px-3.5 py-2.5 text-sm text-luna-danger transition-colors hover:bg-luna-danger-fill">
          <Icon name="logout" className="text-xl" />Đăng xuất
        </button>
      </div>
    </div>
  )

  return (
    <BuyerShellContext.Provider value={shell}>
      <div className="luna min-h-screen antialiased" lang="vi">
        <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-luna-line/60 bg-luna-surface/90 backdrop-blur-md">
          <div className="flex h-full items-center gap-3 px-4 lg:px-6">
            <button
              type="button"
              onClick={() => setDrawerAt(drawerOpen ? null : pathname)}
              aria-label={drawerOpen ? 'Đóng menu tài khoản' : 'Mở menu tài khoản'}
              aria-expanded={drawerOpen}
              className="grid size-9 place-items-center rounded-full border border-luna-line text-luna-body hover:text-luna-primary lg:hidden"
            >
              <Icon name={drawerOpen ? 'close' : 'menu'} className="text-xl" />
            </button>
            <LunaLogo />
            <nav aria-label="Điều hướng chính" className="ml-6 hidden items-center gap-6 text-sm font-medium md:flex">
              {TOP_LINKS.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  className={({ isActive }) => `transition-colors hover:text-luna-primary ${isActive || (l.to === '/buyer/auctions' && pathname.startsWith('/auction/')) ? 'text-luna-primary' : 'text-luna-body'}`}
                >
                  {l.label}
                </NavLink>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {/* Khung số dư: bấm số dư mở Ví, nút con mắt ẩn/hiện nằm trong khung */}
              <div className="hidden items-center gap-1 rounded-full border border-luna-line bg-luna-card/80 py-1 pl-3 pr-1 shadow-[0_0_12px_rgb(116_220_229/0.12)] transition-colors hover:border-luna-primary/50 sm:flex">
                <Link to="/buyer/wallet" title="Ví của tôi / Nạp tiền" className="flex items-center gap-2 py-0.5">
                  <Icon name="account_balance_wallet" className="text-lg text-luna-primary" />
                  <span className="text-xs text-luna-body">Số dư:</span>
                  <Balance value={wallet?.balance} className="text-sm font-semibold text-luna-primary" />
                </Link>
                <BalanceEye />
              </div>
              <Link
                to="/buyer/cart"
                title="Giỏ lô đấu giá"
                aria-label={cartCount > 0 ? `Giỏ lô đấu giá, ${cartCount} lô` : 'Giỏ lô đấu giá'}
                className="relative grid size-9 place-items-center rounded-full text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-primary"
              >
                <Icon name="shopping_bag" className="text-xl" />
                {cartCount > 0 && (
                  <span className="luna-num absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-luna-primary px-1 text-[10px] font-bold leading-4 text-luna-on-primary">{cartCount > 99 ? '99+' : cartCount}</span>
                )}
              </Link>
              <Link
                to="/buyer/gio-hang"
                title="Giỏ Mua trên sàn"
                aria-label={directCount > 0 ? `Giỏ Mua trên sàn, ${directCount} sản phẩm` : 'Giỏ Mua trên sàn'}
                className="relative grid size-9 place-items-center rounded-full text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-primary"
              >
                <Icon name="shopping_cart" className="text-xl" />
                {directCount > 0 && (
                  <span className="luna-num absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-luna-primary px-1 text-[10px] font-bold leading-4 text-luna-on-primary">{directCount > 99 ? '99+' : directCount}</span>
                )}
              </Link>
              <UserMenu name={name} email={user?.user_mail ?? ''} rating={reputation} onLogout={onLogout} />
            </div>
          </div>
        </header>

        {/* Sidebar desktop */}
        <aside className="fixed bottom-0 left-0 top-16 z-30 hidden w-[260px] border-r border-luna-line/60 bg-luna-card/95 lg:block">{sidebar}</aside>

        {/* Sidebar mobile (ngăn kéo) */}
        {drawerOpen && (
          <div className="fixed inset-0 top-16 z-30 lg:hidden">
            <button type="button" aria-label="Đóng menu" onClick={closeDrawer} className="absolute inset-0 bg-luna-bg/70 backdrop-blur-sm" />
            <aside className="relative h-full w-[280px] max-w-[85vw] border-r border-luna-line bg-luna-card shadow-2xl">{sidebar}</aside>
          </div>
        )}

        <div className="pt-16 lg:pl-[260px]">
          <main className="mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-6 lg:px-10">{children}</main>
          <LunaFooter />
        </div>
      </div>
    </BuyerShellContext.Provider>
  )
}

/** Nút ẩn/hiện số dư, nằm trong khung số dư trên header */
function BalanceEye() {
  const { hidden, toggle } = useBalanceHidden()
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? 'Hiện số dư' : 'Ẩn số dư'}
      title={hidden ? 'Hiện số dư' : 'Ẩn số dư'}
      className="grid size-7 place-items-center rounded-full text-luna-body transition-colors hover:bg-luna-elevated hover:text-luna-primary"
    >
      <Icon name={hidden ? 'visibility_off' : 'visibility'} className="text-base" />
    </button>
  )
}
