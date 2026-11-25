import { Fragment, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { Logo } from '../common/Logo'
import { StaffNotificationBell } from '../staff/common/StaffNotificationBell'
import { BackToMyTasksBanner } from '../staff/common/BackToMyTasksBanner'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole } from '../../utils/roles'
import { useNow } from '../../hooks/useNow'
import { canHandleComplaints, canManageAuctions, canViewFinance, canViewReviewQueue, canViewWarehouse } from '../../utils/permissions'
import { ADMIN_PATHS } from '../../utils/adminPaths'
import { STAFF_AUCTION_PATHS, STAFF_FINANCE_PATHS, STAFF_REVIEW_PATH, STAFF_REVIEW_PREFIX, STAFF_SUPPORT_PATHS, STAFF_WAREHOUSE_PATHS } from '../../utils/staffPaths'

interface SidebarItem {
  label: string
  to: string
  icon: string
  /** Mục đang được chọn theo đường dẫn + query hiện tại */
  isActive: (pathname: string, search: URLSearchParams) => boolean
  /** Chỉ hiện khi đủ quyền REVIEW */
  reviewOnly?: boolean
  /** Chỉ hiện cho nhóm kho & vận hành */
  warehouseOnly?: boolean
  /** Chỉ hiện cho nhóm đấu giá */
  auctionOnly?: boolean
  /** Chỉ hiện cho nhóm tài chính */
  financeOnly?: boolean
  /** Chỉ hiện cho nhóm chăm sóc khách hàng */
  supportOnly?: boolean
  /** Chỉ hiện khi có nhóm ngoài REVIEW (hàng đợi task không lease) */
  nonReviewOnly?: boolean
  /** Tiêu đề nhóm trên sidebar (Admin) */
  group?: string
}

const HISTORY_PATH = `${STAFF_REVIEW_PREFIX}/history`
const inQueueArea = (pathname: string) =>
  (pathname === STAFF_REVIEW_PATH || pathname.startsWith(`${STAFF_REVIEW_PREFIX}/`)) && !pathname.startsWith(HISTORY_PATH)

const STAFF_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/staff/home', icon: 'space_dashboard', isActive: (p) => p === '/staff/home' },
  { label: 'Hàng đợi task', to: '/staff/tasks', icon: 'checklist', nonReviewOnly: true, isActive: (p) => p.startsWith('/staff/tasks') },
  {
    label: 'Hàng đợi chung',
    to: STAFF_REVIEW_PATH,
    icon: 'inbox',
    reviewOnly: true,
    isActive: (p, q) => inQueueArea(p) && q.get('status') !== 'IN_PROGRESS',
  },
  {
    label: 'Đang xử lý',
    to: `${STAFF_REVIEW_PATH}?status=IN_PROGRESS`,
    icon: 'pending_actions',
    reviewOnly: true,
    isActive: (p, q) => p === STAFF_REVIEW_PATH && q.get('status') === 'IN_PROGRESS',
  },
  { label: 'Lịch sử duyệt', to: HISTORY_PATH, icon: 'history', reviewOnly: true, isActive: (p) => p.startsWith(HISTORY_PATH) },
  ...(
    [
      ['Đơn gửi kho', STAFF_WAREHOUSE_PATHS.consignments, 'inventory_2'],
      ['Nhận hàng', STAFF_WAREHOUSE_PATHS.inbound, 'move_to_inbox'],
      ['Xuất kho & Bàn giao', STAFF_WAREHOUSE_PATHS.outbound, 'local_shipping'],
      ['Hàng trả về', STAFF_WAREHOUSE_PATHS.returns, 'assignment_return'],
      ['Điều chỉnh tồn kho', STAFF_WAREHOUSE_PATHS.adjustments, 'tune'],
      ['Trả hàng ký gửi về Seller', '/staff/warehouse/consignment-returns', 'keyboard_return'],
      ['Vận chuyển Mua trên sàn', '/staff/warehouse/direct-orders', 'local_shipping'],
    ] as const
  ).map(([label, to, icon]) => ({ label, to, icon, warehouseOnly: true, isActive: (p: string) => p.startsWith(to) })),
  ...(
    [
      ['Hàng đợi ký gửi', STAFF_AUCTION_PATHS.consignments, 'inventory'],
      ['Xét duyệt & Đề xuất giá', STAFF_AUCTION_PATHS.pricing, 'price_check'],
      ['Danh sách phiên', STAFF_AUCTION_PATHS.sessions, 'gavel'],
      ['Lên lịch phiên', STAFF_AUCTION_PATHS.schedule, 'calendar_month'],
      ['Giám sát phiên', STAFF_AUCTION_PATHS.monitor, 'monitor_heart'],
      ['Kiểm tra hàng Premium', '/staff/auction/premium-check', 'fact_check'],
      ['Huỷ phiên', '/staff/auction/cancellations', 'emergency'],
    ] as const
  ).map(([label, to, icon]) => ({ label, to, icon, auctionOnly: true, isActive: (p: string) => p.startsWith(to) })),
  ...(
    [
      ['Giải ngân', STAFF_FINANCE_PATHS.payouts, 'payments'],
      ['Đối soát COD', STAFF_FINANCE_PATHS.cod, 'sync_alt'],
      ['Hoàn tiền', STAFF_FINANCE_PATHS.refunds, 'currency_exchange'],
      ['Báo cáo', STAFF_FINANCE_PATHS.reports, 'monitoring'],
      ['Xác minh sự cố', STAFF_FINANCE_PATHS.incidents, 'shield'],
    ] as const
  ).map(([label, to, icon]) => ({ label, to, icon, financeOnly: true, isActive: (p: string) => p.startsWith(to) })),
  {
    label: 'Khiếu nại',
    to: STAFF_SUPPORT_PATHS.complaints,
    icon: 'inbox',
    supportOnly: true,
    isActive: (p) => p.startsWith(STAFF_SUPPORT_PATHS.complaints),
  },
  { label: 'Khiếu nại điểm uy tín', to: '/staff/support/reputation-appeals', icon: 'workspace_premium', supportOnly: true, isActive: (p) => p.startsWith('/staff/support/reputation-appeals') },
  { label: 'Huỷ đơn bất khả kháng', to: '/staff/support/order-cancellations', icon: 'event_busy', supportOnly: true, isActive: (p) => p.startsWith('/staff/support/order-cancellations') },
]

const OPS = 'Hệ thống & vận hành'
const AUDIT = 'Kiểm toán & kỹ thuật'
const ADMIN_ITEMS: SidebarItem[] = [
  { group: OPS, label: 'Bảng điều khiển', to: ADMIN_PATHS.dashboard, icon: 'space_dashboard', isActive: (p) => p === ADMIN_PATHS.dashboard },
  { group: OPS, label: 'Nhân viên', to: ADMIN_PATHS.staff, icon: 'badge', isActive: (p) => p.startsWith(ADMIN_PATHS.staff) },
  { group: OPS, label: 'Phân quyền', to: ADMIN_PATHS.permissions, icon: 'shield_person', isActive: (p) => p.startsWith(ADMIN_PATHS.permissions) },
  { group: OPS, label: 'Điều phối task', to: ADMIN_PATHS.tasks, icon: 'assignment_ind', isActive: (p) => p.startsWith(ADMIN_PATHS.tasks) },
  { group: OPS, label: 'Điểm uy tín', to: ADMIN_PATHS.reputation, icon: 'workspace_premium', isActive: (p) => p.startsWith(ADMIN_PATHS.reputation) },
  { group: OPS, label: 'Winner thanh toán', to: ADMIN_PATHS.winnerPayments, icon: 'price_check', isActive: (p) => p.startsWith(ADMIN_PATHS.winnerPayments) },
  { group: OPS, label: 'Biểu phí ký gửi', to: ADMIN_PATHS.feeTiers, icon: 'request_quote', isActive: (p) => p.startsWith(ADMIN_PATHS.feeTiers) },
  { group: OPS, label: 'Mẫu thông báo', to: ADMIN_PATHS.templates, icon: 'notifications_active', isActive: (p) => p.startsWith(ADMIN_PATHS.templates) },
  { group: OPS, label: 'Báo cáo', to: ADMIN_PATHS.business, icon: 'monitoring', isActive: (p) => p.startsWith(ADMIN_PATHS.business) },
  { group: AUDIT, label: 'Nhật ký audit', to: ADMIN_PATHS.auditLogs, icon: 'history', isActive: (p) => p.startsWith(ADMIN_PATHS.auditLogs) },
  { group: AUDIT, label: 'Duyệt huỷ phiên', to: ADMIN_PATHS.interventions, icon: 'warning', isActive: (p) => p.startsWith(ADMIN_PATHS.interventions) },
  { group: AUDIT, label: 'Phát lại webhook', to: ADMIN_PATHS.webhooks, icon: 'sync_problem', isActive: (p) => p.startsWith(ADMIN_PATHS.webhooks) },
  { group: AUDIT, label: 'Tác vụ nền', to: ADMIN_PATHS.jobs, icon: 'terminal', isActive: (p) => p.startsWith(ADMIN_PATHS.jobs) },
]

/** Nhãn vai trò dưới tên người dùng */
function roleLabel(user: ReturnType<typeof useAuth>['user']) {
  if (getPrimaryRole(user?.roles) === 'ADMIN') return 'Quản trị viên'
  if (canViewReviewQueue(user)) return 'Thẩm định & Kiểm duyệt'
  if (canManageAuctions(user)) return 'Định giá & Vận hành'
  if (canViewFinance(user)) return 'Chuyên viên Tài chính'
  if (canHandleComplaints(user)) return 'Chuyên viên CSKH'
  return canViewWarehouse(user) ? 'Chuyên viên Kho & Logistics' : 'Nhân viên'
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const role = getPrimaryRole(user?.roles)
  const items = (role === 'ADMIN' ? ADMIN_ITEMS : STAFF_ITEMS).filter(
    (item) =>
      (!item.reviewOnly || canViewReviewQueue(user)) &&
      (!item.warehouseOnly || canViewWarehouse(user)) &&
      (!item.auctionOnly || canManageAuctions(user)) &&
      (!item.financeOnly || canViewFinance(user)) &&
      (!item.supportOnly || canHandleComplaints(user)) &&
      (!item.nonReviewOnly || (user?.staff_groups ?? []).some((g) => g !== 'REVIEW')),
  )
  const systemLabel = role === 'ADMIN' ? 'Hệ thống quản trị' : canViewReviewQueue(user) ? 'Hệ thống kiểm duyệt' : canViewWarehouse(user) ? 'Staff Ops · Kho & Vận hành' : canManageAuctions(user) ? 'Staff Ops · Đấu giá' : canViewFinance(user) ? 'Staff Ops · Finance' : canHandleComplaints(user) ? 'Staff Ops · CSKH' : 'Hệ thống nhân viên'
  const { pathname, search } = useLocation()
  const query = new URLSearchParams(search)
  return (
    <>
      <nav aria-label="Console" className="flex flex-col gap-1 p-4">
        {items.map((item, index) => {
          const active = item.isActive(pathname, query)
          const heading = item.group && item.group !== items[index - 1]?.group ? item.group : null
          return (
            <Fragment key={item.to}>
            {heading && (
              <p className={`px-4 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-luna-muted ${index > 0 ? 'mt-4' : ''}`}>{heading}</p>
            )}
            <Link
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`relative flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium transition ${
                active
                  ? 'bg-luna-primary/10 text-luna-primary before:absolute before:inset-y-1 before:-left-4 before:w-[3px] before:rounded-full before:bg-luna-primary before:shadow-[0_0_10px_rgb(116_220_229/0.6)]'
                  : 'text-luna-body hover:bg-white/[0.03] hover:text-luna-text'
              }`}
            >
              <Icon name={item.icon} className="text-xl" />
              {item.label}
            </Link>
            </Fragment>
          )
        })}
      </nav>
      <div className="mt-auto border-t border-white/5 p-4">
        <p className="flex items-center gap-2 px-2 text-sm text-luna-body">
          <Icon name="verified_user" className="text-lg text-luna-primary" />
          {systemLabel}
        </p>
        {/* Trên mobile thanh trên cùng bị ẩn nên đặt nút đăng xuất ở đây */}
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-3 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-luna-muted transition hover:text-luna-danger lg:hidden"
        >
          <Icon name="logout" className="text-base" />
          Đăng xuất
        </button>
      </div>
    </>
  )
}

/** Ô tìm kiếm trên thanh trên cùng: Staff REVIEW tìm hồ sơ trong hàng đợi chung, Staff FINANCE tìm khoản giải ngân. */
function ConsoleSearch({
  target = STAFF_REVIEW_PATH,
  label = 'Tìm hồ sơ',
  placeholder = 'Tìm kiếm hồ sơ, sản phẩm…',
}: {
  target?: string
  label?: string
  placeholder?: string
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `${target}?q=${encodeURIComponent(q)}` : target)
  }
  return (
    <form role="search" onSubmit={submit} className="relative w-full max-w-sm">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        maxLength={100}
        aria-label={label}
        placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-white/5 bg-luna-surface pl-9 pr-3 text-xs text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
      />
    </form>
  )
}

const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

/** Đồng hồ giờ Việt Nam + trạng thái kết nối bảo mật trên thanh trên cùng của Staff FINANCE */
function FinanceStatus() {
  const now = useNow()
  return (
    <>
      <span className="hidden h-9 items-center gap-2 rounded-lg border border-white/5 bg-luna-surface px-3 font-mono text-xs xl:inline-flex">
        <span aria-hidden className="size-2 rounded-full bg-luna-primary" />
        <time className="tabular-nums text-luna-body">{clock.format(now)}</time>
        <span aria-hidden className="h-3.5 w-px bg-white/10" />
        <span className="font-semibold text-luna-text">GMT+7</span>
      </span>
      <span className="hidden h-9 items-center gap-2 rounded-lg border border-white/5 bg-luna-surface px-3 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-luna-primary xl:inline-flex">
        <span aria-hidden className="size-1.5 rounded-full bg-luna-primary shadow-[0_0_0_3px_rgb(116_220_229/0.18)]" /> Live secure
      </span>
    </>
  )
}

function TopBar() {
  const { user, logout } = useAuth()
  const notAdmin = getPrimaryRole(user?.roles) !== 'ADMIN'
  const isStaff = notAdmin && canViewReviewQueue(user)
  const isFinance = notAdmin && !isStaff && canViewFinance(user)
  const isSupport = notAdmin && !isStaff && !isFinance && canHandleComplaints(user)
  const name = user?.full_name || user?.user_name
  return (
    <div className="sticky top-0 z-20 hidden h-20 items-center justify-between gap-6 border-b border-white/5 bg-luna-bg/90 px-8 backdrop-blur lg:flex">
      {isStaff ? (
        <ConsoleSearch />
      ) : isFinance ? (
        <ConsoleSearch target={STAFF_FINANCE_PATHS.payouts} label="Tìm khoản giải ngân" placeholder="Tìm theo người bán, sản phẩm…" />
      ) : isSupport ? (
        <ConsoleSearch target={STAFF_SUPPORT_PATHS.complaints} label="Tìm khiếu nại" placeholder="Tìm đơn hàng, sản phẩm, khách hàng…" />
      ) : (
        <span />
      )}
      <div className="flex items-center gap-5">
        {isFinance && <FinanceStatus />}
        <StaffNotificationBell />
        <span aria-hidden className="h-8 w-px bg-white/10" />
        <span className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-luna-primary text-luna-on-primary" title={name}>
            <Icon name="person" className="text-xl" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="max-w-56 truncate text-base font-bold leading-tight text-luna-text">{name}</span>
            <span className="text-xs text-luna-muted">{roleLabel(user)}</span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Đăng xuất"
          title="Đăng xuất"
          className="grid size-9 place-items-center rounded-full text-luna-body transition hover:bg-white/5 hover:text-luna-danger"
        >
          <Icon name="logout" className="text-xl" />
        </button>
      </div>
    </div>
  )
}

/** Khung chung của console Staff và Admin: sidebar cố định + thanh trên cùng trên desktop, menu thu gọn trên mobile. */
export function ConsoleLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  // Dashboard Admin nhiều số liệu nên được dùng thêm chiều ngang của màn hình lớn
  const { pathname } = useLocation()
  const width = pathname === ADMIN_PATHS.business ? 'max-w-[1560px]' : pathname.startsWith('/staff/') || pathname.startsWith('/admin/') ? 'max-w-[1280px]' : 'max-w-[1120px]'
  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-white/5 bg-luna-surface lg:flex">
        <div className="flex h-20 items-center border-b border-white/5 px-6">
          <Logo size="sm" />
        </div>
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-20 border-b border-white/5 bg-luna-surface lg:hidden">
        <div className="flex h-16 items-center gap-3 px-4">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Mở/đóng menu"
            aria-expanded={menuOpen}
            className="grid size-10 place-items-center rounded-full text-luna-body transition hover:bg-white/5"
          >
            <Icon name={menuOpen ? 'close' : 'menu'} className="text-2xl" />
          </button>
          <Logo />
        </div>
        {menuOpen && (
          <div className="flex flex-col border-t border-white/5">
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </div>
        )}
      </header>

      <TopBar />

      <main className={`mx-auto flex w-full flex-col gap-8 px-4 py-8 sm:px-8 ${width}`}>
        <Outlet />
      </main>
      {/* Làm xong task / xuất bản phiên: tự chuyển về hàng đợi task của mình sau 2 giây */}
      <BackToMyTasksBanner />
    </div>
  )
}
