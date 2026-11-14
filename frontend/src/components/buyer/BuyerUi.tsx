import type { ReactNode } from 'react'
import { Icon } from '../common/Icon'
import { inputCls } from './buyerStyles'

/** Khối dùng chung của các trang Buyer (style Luna Cyana giống guest home: chữ Inter/Be Vietnam, số luna-num). */

export function PageHeader({ trail, title, text, aside }: { trail: string[]; title: string; text?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
      <div className="flex flex-col gap-2">
        <nav aria-label="Vị trí" className="flex flex-wrap items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.25em] text-luna-cyan">
          {trail.map((t, i) => (
            <span key={t} className="flex items-center gap-1">
              {i > 0 && <Icon name="chevron_right" className="text-sm text-luna-mist/60" />}
              {t}
            </span>
          ))}
        </nav>
        <h1 className="text-3xl font-semibold text-luna-ink sm:text-4xl">{title}</h1>
        {text && <p className="max-w-2xl text-sm leading-relaxed text-luna-mist">{text}</p>}
      </div>
      {aside}
    </header>
  )
}

export function StatTile({ label, icon, value, sub, action, tone = 'cyan' }: { label: string; icon: string; value: ReactNode; sub: ReactNode; action?: ReactNode; tone?: 'cyan' | 'alert' }) {
  const alert = tone === 'alert'
  return (
    <div className={`flex flex-col justify-between gap-3 rounded-luna border p-5 shadow-[0_12px_32px_-8px_rgb(2_10_16/0.65)] ${alert ? 'border-luna-alert/40 bg-luna-alert-deep/40' : 'border-luna-line bg-luna-mid/60'}`}>
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-luna-mist">
        <span>{label}</span>
        <Icon name={icon} className={`text-xl ${alert ? 'text-luna-alert' : 'text-luna-cyan'}`} />
      </div>
      <div className={`luna-num text-2xl font-bold tracking-tight sm:text-[28px] ${alert ? 'text-luna-alert' : 'text-luna-ink'}`}>{value}</div>
      <div className="flex items-center justify-between gap-2 text-xs text-luna-mist">
        <span>{sub}</span>
        {action}
      </div>
    </div>
  )
}

const BANNER_TONE = {
  alert: 'border-luna-alert/40 bg-luna-alert-deep/50 text-luna-alert',
  warn: 'border-amber-300/40 bg-amber-950/40 text-amber-200',
  ok: 'border-emerald-400/40 bg-emerald-950/40 text-emerald-300',
  info: 'border-luna-cyan/40 bg-luna-high/70 text-luna-cyan',
}

export function Banner({ tone, icon, title, children, action }: { tone: keyof typeof BANNER_TONE; icon: string; title?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'alert' ? 'alert' : 'status'} className={`flex flex-col gap-3 rounded-luna border p-4 sm:flex-row sm:items-center sm:justify-between ${BANNER_TONE[tone]}`}>
      <div className="flex items-start gap-3">
        <Icon name={icon} className="mt-0.5 shrink-0 text-2xl" />
        <div className="text-sm leading-relaxed text-luna-ink">
          {title && <p className="font-semibold">{title}</p>}
          <div className={title ? 'text-luna-mist' : ''}>{children}</div>
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}

/** Khung nội dung chuẩn (thẻ tối viền mảnh) */
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-luna border border-luna-line bg-luna-mid/50 p-5 shadow-[0_12px_32px_-8px_rgb(2_10_16/0.65)] sm:p-7 ${className}`}>{children}</section>
}

/** Tiêu đề khối có số thứ tự "01" như thiết kế */
export function SectionTitle({ index, title, text, aside }: { index?: string; title: string; text?: string; aside?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {index && <span className="luna-num mt-0.5 text-sm font-bold text-luna-cyan">{index}</span>}
        <div>
          <h2 className="text-xl font-semibold text-luna-ink">{title}</h2>
          {text && <p className="mt-1 text-sm text-luna-mist">{text}</p>}
        </div>
      </div>
      {aside}
    </div>
  )
}

const PILL_TONE = {
  cyan: 'border-luna-cyan/40 bg-luna-cyan/10 text-luna-cyan',
  alert: 'border-luna-alert/40 bg-luna-alert/10 text-luna-alert',
  warn: 'border-amber-300/40 bg-amber-300/10 text-amber-200',
  ok: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
  mute: 'border-luna-line bg-luna-high text-luna-mist',
}
export type PillTone = keyof typeof PILL_TONE

export function Pill({ tone, icon, dot, children }: { tone: PillTone; icon?: string; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${PILL_TONE[tone]}`}>
      {dot && <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" aria-hidden="true" />}
      {icon && <Icon name={icon} className="text-sm" />}
      {children}
    </span>
  )
}

/** Ô chọn có mũi tên riêng (bỏ giao diện mặc định của trình duyệt) */
export function Select({ value, onChange, children, label, className = '' }: { value: string; onChange: (v: string) => void; children: ReactNode; label: string; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} cursor-pointer appearance-none pr-9`}>
        {children}
      </select>
      <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-mist" />
    </div>
  )
}

/** Phân trang + "Hiển thị a–b trên tổng số N {unit}" */
export function Pager({ page, totalPages, total, shown, size, unit, onChange }: { page: number; totalPages: number; total: number; shown: number; size: number; unit: string; onChange: (p: number) => void }) {
  const from = (page - 1) * size + 1
  // Tối đa 5 nút số quanh trang hiện tại
  const start = Math.max(1, Math.min(page - 2, totalPages - 4))
  const pages = Array.from({ length: Math.min(5, totalPages) }, (_, i) => start + i)
  const btn = 'grid size-9 place-items-center rounded-full border text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <nav aria-label="Phân trang" className="flex flex-col items-center justify-between gap-3 border-t border-luna-line/60 pt-5 sm:flex-row">
      <p className="text-sm text-luna-mist">
        Hiển thị <span className="luna-num font-semibold text-luna-ink">{from}–{from + shown - 1}</span> trên tổng số <span className="luna-num font-semibold text-luna-cyan">{total}</span> {unit}
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước" className={`${btn} border-luna-line text-luna-mist hover:text-luna-cyan`}><Icon name="chevron_left" className="text-lg" /></button>
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              aria-current={p === page ? 'page' : undefined}
              className={`luna-num ${btn} ${p === page ? 'border-luna-cyan bg-luna-cyan font-bold text-luna-deep' : 'border-luna-line text-luna-mist hover:text-luna-cyan'}`}
            >
              {p}
            </button>
          ))}
          <button type="button" disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Trang sau" className={`${btn} border-luna-line text-luna-mist hover:text-luna-cyan`}><Icon name="chevron_right" className="text-lg" /></button>
        </div>
      )}
    </nav>
  )
}

/** Nhãn bộ lọc đang áp dụng, có nút bỏ */
export function Chip({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-luna-cyan/40 bg-luna-cyan/10 py-1 pl-3 pr-1 font-medium text-luna-cyan">
      {children}
      <button type="button" onClick={onClear} aria-label="Bỏ bộ lọc này" className="grid size-5 place-items-center rounded-full hover:bg-luna-cyan/20">
        <Icon name="close" className="text-sm" />
      </button>
    </span>
  )
}
