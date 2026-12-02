import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../state/authStore'
import { useMyProfile } from '../../state/profileStore'
import type { UserProfile } from '../../types/profile'
import { Icon } from '../common/Icon'
import { LunaLogo } from '../guest/LunaUi'
import { LunaFooter } from '../guest/LunaInfoSections'
import { initials } from '../buyer/buyerShell'
import { formatReputation, reputationScore } from '../../utils/reputation'
import { LegalLinks } from '../legal/LegalLinks'

const SITE = 'LUNA CYANA'

type SideItem = { label: string; icon: string; to: string; also?: string }

/** Menu dọc Kênh người bán, chia nhóm giống sidebar Buyer */
const GROUPS: { title: string | null; items: SideItem[] }[] = [
  {
    title: null,
    items: [
      { label: 'Tổng quan', to: '/seller/dashboard', icon: 'dashboard' },
      { label: 'Kho', to: '/seller/inventory', icon: 'inventory_2' },
      { label: 'Ký gửi đấu giá', to: '/seller/consignments', icon: 'move_to_inbox' },
      { label: 'Phiên đấu giá', to: '/seller/auctions', icon: 'gavel', also: '/seller/auction/' },
    ],
  },
  {
    title: 'Đơn hàng & doanh thu',
    items: [
      { label: 'Đơn đấu giá', to: '/seller/orders', icon: 'receipt_long' },
      { label: 'Đơn Mua trên sàn', to: '/seller/don-mua-tren-san', icon: 'shopping_bag' },
      { label: 'Trả hàng', to: '/seller/tra-hang', icon: 'assignment_return' },
      { label: 'Doanh thu', to: '/seller/revenue', icon: 'payments' },
      { label: 'Ví Luna Cyana', to: '/seller/wallet', icon: 'account_balance_wallet' },
    ],
  },
  {
    title: 'Gian hàng',
    items: [
      { label: 'Hồ sơ người bán', to: '/seller/profile', icon: 'account_circle' },
      { label: 'Điểm uy tín', to: '/seller/trust', icon: 'workspace_premium' },
    ],
  },
  {
    title: 'Trợ giúp',
    items: [
      { label: 'Hướng dẫn người bán', to: '/huong-dan/nguoi-ban', icon: 'menu_book' },
    ],
  },
]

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

function UserMenu({ name, email, profile, onLogout }: { name: string; email: string; profile: UserProfile | null; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const [openAt, setOpenAt] = useState(pathname)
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
        <Avatar name={name} src={profile?.avatar_url} />
        <span className="hidden max-w-36 truncate text-sm font-medium text-luna-text md:block">{name}</span>
        <Icon name="expand_more" className={`hidden text-lg text-luna-body transition-transform md:block ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-72 origin-top-right overflow-hidden rounded-luna border border-luna-line bg-luna-card shadow-2xl transition-[opacity,scale] duration-150 ease-luna-out starting:opacity-0 motion-safe:starting:scale-97">
          <div className="flex items-center gap-3 border-b border-luna-line px-4 py-3">
            <Avatar name={name} src={profile?.avatar_url} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-luna-text">{name}</p>
              <p className="truncate text-xs text-luna-body">{email}</p>
              {reputationScore(profile, 'SELLER') != null && (
                <p className="mt-1 flex items-center gap-1 text-xs text-luna-primary">
                  <Icon name="star" className="text-sm" />Điểm uy tín <span className="luna-num font-semibold">{formatReputation(reputationScore(profile, 'SELLER') ?? 0)}</span>
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-col p-1.5">
            <Link role="menuitem" to="/seller/profile" className={item}><Icon name="account_circle" className="text-lg" />Hồ sơ người bán</Link>
            <Link role="menuitem" to="/seller/trust" className={item}><Icon name="hotel_class" className="text-lg" />Điểm uy tín</Link>
            {profile && <Link role="menuitem" to={`/nguoi-ban/${encodeURIComponent(String(profile.user_id))}`} className={item}><Icon name="storefront" className="text-lg" />Xem trang cửa hàng công khai</Link>}
            <Link role="menuitem" to="/huong-dan/nguoi-ban" className={item}><Icon name="menu_book" className="text-lg" />Hướng dẫn người bán</Link>
            <button role="menuitem" type="button" onClick={onLogout} className={`${item} mt-1 border-t border-luna-line pt-2.5 hover:bg-luna-danger-fill hover:text-luna-danger`}>
              <Icon name="logout" className="text-lg" />Đăng xuất
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function SideLink({ item, active, onNavigate }: { item: SideItem; active: boolean; onNavigate: () => void }) {
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`relative flex items-center gap-3 rounded-luna-sm px-3.5 py-2.5 text-sm transition-colors ${
        active
          ? 'bg-luna-primary/10 font-semibold text-luna-primary before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-luna-primary'
          : 'text-luna-body hover:bg-luna-elevated hover:text-luna-text'
      }`}
    >
      <Icon name={item.icon} className="shrink-0 text-xl" /><span className="leading-snug">{item.label}</span>
    </NavLink>
  )
}

/**
 * Khung chung các trang Seller, cùng bố cục với khu Buyer: header gọn (logo, nhãn Kênh người bán, menu tài khoản)
 * + menu dọc bên trái 260px chia nhóm + footer. Màn hẹp: menu dọc chuyển vào ngăn kéo.
 */
export function SellerLayout({ title, children }: { title: string; children: ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Hồ sơ dùng chung với trang Hồ sơ người bán: sửa tên / đổi ảnh xong navbar và sidebar cập nhật ngay
  const profile = useMyProfile(user?.user_id)
  const [drawerAt, setDrawerAt] = useState<string | null>(null)
  const drawerOpen = drawerAt === pathname

  useEffect(() => {
    const prev = document.title
    document.title = `${title} | ${SITE}`
    return () => { document.title = prev }
  }, [title])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [pathname])

  const onLogout = useCallback(() => {
    void logout().then(() => navigate('/', { replace: true }))
  }, [logout, navigate])

  const name = profile?.full_name || user?.full_name || user?.user_name || 'Người bán'
  const reputation = reputationScore(profile, 'SELLER')
  const active = (n: SideItem) => pathname === n.to || pathname.startsWith(`${n.to}/`) || (!!n.also && pathname.startsWith(n.also))
  const closeDrawer = () => setDrawerAt(null)

  const sidebar = (
    <div className="flex h-full flex-col justify-between">
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mb-5 rounded-luna border border-luna-line bg-luna-elevated/60 p-4 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]">
          <div className="flex items-center gap-3">
            <Avatar name={name} src={profile?.avatar_url} size="lg" />
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-luna-text">{name}</h3>
              <span className="mt-0.5 inline-block rounded-full bg-luna-elevated px-2 py-0.5 text-[10px] font-semibold tracking-wider text-luna-primary">NGƯỜI BÁN</span>
            </div>
          </div>
          {reputation != null && (
            <div className="mt-3 flex items-center justify-between rounded-luna-sm bg-luna-surface/60 px-3 py-2 text-xs">
              <span className="text-luna-body">Điểm uy tín</span>
              <span className="luna-num flex items-center gap-1 font-semibold text-luna-primary"><Icon name="star" className="text-sm" />{formatReputation(reputation)}</span>
            </div>
          )}
        </div>
        <nav aria-label="Kênh người bán" className="flex flex-col gap-1">
          {GROUPS.map((g) => (
            <div key={g.title ?? 'main'} className="flex flex-col gap-1">
              {g.title && <p className="mt-4 px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-luna-muted">{g.title}</p>}
              {g.items.map((i) => <SideLink key={i.to} item={i} active={active(i)} onNavigate={closeDrawer} />)}
            </div>
          ))}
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
    <div className="luna min-h-screen antialiased" lang="vi">
      <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-luna-line/60 bg-luna-surface/90 backdrop-blur-md">
        <div className="flex h-full items-center gap-3 px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setDrawerAt(drawerOpen ? null : pathname)}
            aria-label={drawerOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={drawerOpen}
            className="grid size-9 place-items-center rounded-full border border-luna-line text-luna-body hover:text-luna-primary lg:hidden"
          >
            <Icon name={drawerOpen ? 'close' : 'menu'} className="text-xl" />
          </button>
          <LunaLogo />
          <span className="hidden whitespace-nowrap rounded-full border border-luna-primary/30 bg-luna-primary/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.2em] text-luna-primary sm:inline">KÊNH NGƯỜI BÁN</span>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <UserMenu name={name} email={user?.user_mail ?? ''} profile={profile} onLogout={onLogout} />
          </div>
        </div>
      </header>

      {/* Menu dọc desktop */}
      <aside className="fixed bottom-0 left-0 top-16 z-30 hidden w-[260px] border-r border-luna-line/60 bg-luna-card/95 lg:block">{sidebar}</aside>

      {/* Menu dọc mobile (ngăn kéo) */}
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
  )
}
