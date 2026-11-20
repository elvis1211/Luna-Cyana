import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import logoImg from '../../assets/luna/logo.png'

const MARK_SIZE = {
  /** Thanh bên console (rộng 256px) */
  sm: { badge: 'size-9', text: 'text-xl' },
  /** Header trang khách, navbar, trang đăng nhập */
  md: { badge: 'size-10', text: 'text-lg sm:text-2xl' },
  lg: { badge: 'size-12', text: 'text-2xl sm:text-3xl' },
}

/** Hình + chữ của logo Luna Cyana (không kèm liên kết): thiếu nữ tóc dài trên vầng trăng (ảnh gốc, đã cắt sát vầng trăng và thu về 256px). */
export function LunaMark({ size = 'md', withTagline = false }: { size?: keyof typeof MARK_SIZE; withTagline?: boolean }) {
  const s = MARK_SIZE[size]
  return (
    <span className="flex shrink-0 items-center gap-3">
      <span
        className={`flex ${s.badge} shrink-0 items-center justify-center overflow-hidden rounded-full border border-luna-primary/50 bg-luna-card shadow-[0_0_16px_rgb(116_220_229/0.25)] transition-shadow group-hover:shadow-[0_0_24px_rgb(116_220_229/0.5)]`}
      >
        <img src={logoImg} alt="" className="size-full object-cover object-center" />
      </span>
      <span className="flex flex-col">
        <span className={`whitespace-nowrap font-luna-display ${s.text} font-bold leading-none tracking-wider text-luna-primary`}>LUNA CYANA</span>
        {withTagline && <span className="mt-1 text-[9px] uppercase tracking-[0.25em] text-luna-body">Haute Enchères</span>}
      </span>
    </span>
  )
}

/** Logo Luna Cyana dẫn về trang chủ */
export function LunaLogo({ withTagline = false, size = 'md', className = '' }: { withTagline?: boolean; size?: keyof typeof MARK_SIZE; className?: string }) {
  return (
    <Link to="/" className={`group flex shrink-0 items-center ${className}`} aria-label="Luna Cyana, về trang chủ">
      <LunaMark size={size} withTagline={withTagline} />
    </Link>
  )
}

/** Tiêu đề section: dòng nhãn nhỏ cyan + tiêu đề serif + mô tả. */
export function SectionHeading({
  eyebrow, title, desc, center = false, eyebrowIcon, live = false,
}: {
  eyebrow: string
  title: ReactNode
  desc?: string
  center?: boolean
  eyebrowIcon?: string
  live?: boolean
}) {
  return (
    <div className={center ? 'mx-auto flex max-w-3xl flex-col items-center text-center' : ''}>
      <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-luna-primary">
        {live && <span className="size-2.5 rounded-full bg-luna-primary motion-safe:animate-ping" aria-hidden="true" />}
        {eyebrowIcon && <Icon name={eyebrowIcon} className="text-lg" />}
        {eyebrow}
      </span>
      <h2 className="mt-1 text-3xl font-bold text-luna-text sm:text-4xl">{title}</h2>
      {desc && <p className="mt-1 max-w-xl text-sm text-luna-body sm:text-base">{desc}</p>}
    </div>
  )
}

/** Nhãn trạng thái phiên: đang diễn ra (cyan, nhấp nháy) hoặc sắp diễn ra (bạc). */
export function StatusPill({ live, children }: { live: boolean; children: ReactNode }) {
  return live ? (
    <span className="flex items-center gap-1 rounded-full border border-luna-primary bg-luna-primary/20 px-2.5 py-1 text-[11px] font-semibold text-luna-primary shadow-[0_0_10px_rgb(116_220_229/0.3)]">
      <span className="size-1.5 rounded-full bg-luna-primary motion-safe:animate-pulse" aria-hidden="true" />
      {children}
    </span>
  ) : (
    <span className="flex items-center gap-1 rounded-full border border-luna-body bg-luna-body/20 px-2.5 py-1 text-[11px] font-semibold text-luna-body">
      <span className="size-1.5 rounded-full bg-luna-body" aria-hidden="true" />
      {children}
    </span>
  )
}

/** Mã lot nhỏ ở góc ảnh. */
export function LotCode({ children, size = 'sm' }: { children: ReactNode; size?: 'sm' | 'md' }) {
  return (
    <span className={`luna-num rounded-full border border-luna-line bg-luna-surface/80 px-2.5 py-1 text-luna-body ${size === 'sm' ? 'text-[11px]' : 'text-xs'}`}>
      {children}
    </span>
  )
}

/** Nút "yêu thích": khách chưa đăng nhập nên dẫn tới trang đăng nhập. */
export function FavoriteLink({ name, className = '' }: { name: string; className?: string }) {
  return (
    <Link
      to="/login"
      aria-label={`Đăng nhập để lưu ${name} vào yêu thích`}
      className={`flex size-8 items-center justify-center rounded-full bg-luna-surface/70 text-luna-body backdrop-blur transition-colors hover:text-luna-danger ${className}`}
    >
      <Icon name="favorite" className="text-lg" />
    </Link>
  )
}

/**
 * Trạng thái của một khối dữ liệu API: khung xương khi đang tải, thông báo khi lỗi hoặc trống.
 * Trả null khi đã có dữ liệu để section tự vẽ thẻ.
 */
export function SliceState({
  loading, error, empty, emptyText, skeletons, skeletonCls, gridCls,
}: {
  loading: boolean
  error: string
  empty: boolean
  emptyText: string
  skeletons: number
  skeletonCls: string
  gridCls: string
}) {
  if (loading) {
    return (
      <div className={gridCls} aria-busy="true" aria-label="Đang tải">
        {Array.from({ length: skeletons }, (_, i) => (
          <div key={i} className={`motion-safe:animate-pulse rounded-luna border border-luna-line bg-luna-elevated/50 ${skeletonCls}`} />
        ))}
      </div>
    )
  }
  if (error || empty) {
    return (
      <div role={error ? 'alert' : 'status'} className="flex flex-col items-center gap-2 rounded-luna border border-dashed border-luna-line bg-luna-card/60 px-6 py-10 text-center">
        <Icon name={error ? 'cloud_off' : 'hourglass_empty'} className="text-3xl text-luna-muted" />
        <p className="text-sm text-luna-body">{error ? 'Chưa tải được dữ liệu. Vui lòng thử lại sau.' : emptyText}</p>
      </div>
    )
  }
  return null
}

/** Hero ngắn đầu mỗi trang con: nhãn pill, tiêu đề lớn, mô tả, nội dung phụ (thanh tin cậy, tìm kiếm…). */
export function PageHero({
  eyebrow, title, desc, children, align = 'center', image,
}: {
  eyebrow: string
  title: ReactNode
  desc?: ReactNode
  children?: ReactNode
  align?: 'center' | 'left'
  /** Ảnh nền mờ phía sau (tuỳ chọn) */
  image?: string
}) {
  const center = align === 'center'
  return (
    <section className="relative w-full overflow-hidden bg-luna-bg px-6 pb-12 pt-14 lg:px-12">
      {image && (
        <div className="absolute inset-0" aria-hidden="true">
          <img src={image} alt="" className="size-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-linear-to-t from-luna-surface via-luna-surface/70 to-luna-bg/60" />
        </div>
      )}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(116_220_229/0.14),transparent_60%)]" aria-hidden="true" />
      <div className={`relative mx-auto flex max-w-7xl flex-col gap-4 ${center ? 'items-center text-center' : 'items-start'}`}>
        <span className="inline-flex items-center gap-2 rounded-full border border-luna-primary/30 bg-luna-elevated/70 px-4 py-1.5 backdrop-blur-md">
          <span className="size-1.5 rounded-full bg-luna-primary" aria-hidden="true" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-luna-primary">{eyebrow}</span>
        </span>
        <h1 className="luna-moonlight text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{title}</h1>
        {desc && <p className={`max-w-2xl text-sm leading-relaxed text-luna-body sm:text-base ${center ? '' : ''}`}>{desc}</p>}
        {children}
      </div>
    </section>
  )
}

/** Thanh breadcrumb: mục cuối là trang hiện tại (không phải link). */
export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-luna-body">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={`${it.label}-${i}`} className="flex items-center gap-1.5">
            {i > 0 && <Icon name="chevron_right" className="text-sm text-luna-muted" />}
            {it.to ? (
              <Link to={it.to} className="transition-colors hover:text-luna-primary">{it.label}</Link>
            ) : (
              <span aria-current="page" className="font-medium text-luna-text">{it.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** Phân trang gọn: Trước · 1 2 3 … n · Sau */
export function Pager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null
  const pages: (number | '…')[] = []
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p)
    else if (pages[pages.length - 1] !== '…') pages.push('…')
  }
  const btn = 'flex h-9 min-w-9 items-center justify-center rounded-luna-sm border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <nav aria-label="Phân trang" className="flex items-center justify-center gap-2">
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước"
        className={`${btn} border-luna-line bg-luna-card text-luna-body hover:text-luna-primary`}>
        <Icon name="chevron_left" className="text-lg" />
      </button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="px-1 text-luna-body">…</span>
        ) : (
          <button key={p} type="button" onClick={() => onChange(p)} aria-current={p === page ? 'page' : undefined}
            className={`${btn} luna-num ${p === page ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'}`}>
            {p}
          </button>
        ),
      )}
      <button type="button" disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Trang sau"
        className={`${btn} border-luna-line bg-luna-card text-luna-body hover:text-luna-primary`}>
        <Icon name="chevron_right" className="text-lg" />
      </button>
    </nav>
  )
}

/** Khối trạng thái trống có biểu tượng phát sáng và hành động gợi ý (theo khối "empty state" của thiết kế). */
export function EmptyBlock({ icon, title, text, children }: { icon: string; title: string; text: string; children?: ReactNode }) {
  return (
    <div role="status" className="relative flex flex-col items-center gap-4 overflow-hidden rounded-luna border border-luna-line bg-luna-card/80 px-6 py-12 text-center">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgb(116_220_229/0.10),transparent_60%)]" aria-hidden="true" />
      <span className="relative flex size-16 items-center justify-center rounded-full border border-luna-primary/40 bg-luna-elevated text-luna-primary shadow-[0_0_24px_rgb(116_220_229/0.25)]">
        <Icon name={icon} className="text-3xl" />
      </span>
      <h3 className="relative text-xl font-bold text-luna-text">{title}</h3>
      <p className="relative max-w-xl text-sm text-luna-body">{text}</p>
      {children && <div className="relative flex flex-col items-center gap-3 sm:flex-row">{children}</div>}
    </div>
  )
}

/** Khung section: nền xen kẽ abyss / deep như thiết kế. */
export function LunaSection({
  id, tone = 'deep', className = '', children,
}: {
  id?: string
  tone?: 'deep' | 'abyss'
  className?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={`w-full scroll-mt-20 px-6 py-16 lg:px-12 ${tone === 'abyss' ? 'bg-luna-bg' : 'bg-luna-surface'} ${className}`}>
      <div className="mx-auto flex max-w-7xl flex-col gap-10">{children}</div>
    </section>
  )
}
