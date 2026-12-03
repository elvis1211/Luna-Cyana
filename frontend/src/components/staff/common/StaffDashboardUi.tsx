import type { ReactNode } from 'react'
import { Icon } from '../../common/Icon'

/**
 * Bộ khung chữ dùng chung cho các dashboard Staff, cùng thang chữ với dashboard Seller/Buyer
 * (PageHeader, StatTile, SectionTitle trong components/buyer/BuyerUi):
 * - Tiêu đề trang 30/36px semibold, mô tả 14px.
 * - Ô số liệu: nhãn 12px in hoa, số 24/28px Inter tabular (luna-num), chú thích 12–14px.
 * - Tiêu đề khối 20px semibold, phụ đề 14px.
 */

export function StaffDashboardHeader({
  title,
  text,
  meta,
  aside,
  asideBesideFrom = 'lg',
}: {
  title: string
  text?: ReactNode
  meta?: ReactNode
  aside?: ReactNode
  /** Từ cỡ màn hình nào thì cụm nút nằm cạnh tiêu đề (cụm nút dài nên chọn xl để không ép tiêu đề) */
  asideBesideFrom?: 'lg' | 'xl'
}) {
  return (
    <header
      className={`flex flex-col justify-between gap-5 ${asideBesideFrom === 'xl' ? 'xl:flex-row xl:items-end' : 'lg:flex-row lg:items-end'}`}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">{title}</h1>
        {text && <p className="max-w-2xl text-sm leading-relaxed text-luna-body">{text}</p>}
        {meta && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-luna-muted">{meta}</div>}
      </div>
      {aside && <div className="flex flex-wrap items-center gap-3">{aside}</div>}
    </header>
  )
}

/** alert: ô nền đỏ cho việc gấp · danger: chỉ tô đỏ con số (trạng thái xấu nhưng không gấp) */
export type StaffStatTone = 'plain' | 'cyan' | 'alert' | 'danger' | 'warn'

const VALUE_TONE: Record<StaffStatTone, string> = {
  plain: 'text-luna-text',
  cyan: 'text-luna-primary',
  alert: 'text-luna-danger',
  danger: 'text-luna-danger',
  warn: 'text-[#f5b94a]',
}
const ICON_TONE: Record<StaffStatTone, string> = {
  plain: 'text-luna-primary',
  cyan: 'text-luna-primary',
  alert: 'text-luna-danger',
  danger: 'text-luna-danger',
  warn: 'text-[#f5b94a]',
}

/** Ô số liệu: nhãn in hoa, con số nổi bật, đơn vị nhỏ đi kèm, chú thích bên dưới */
export function StaffStat({
  label,
  icon,
  badge,
  value,
  unit,
  sub,
  tone = 'plain',
}: {
  label: string
  icon?: string
  /** Thay cho icon, vd. nhãn LIVE */
  badge?: ReactNode
  value: ReactNode
  unit?: ReactNode
  sub?: ReactNode
  tone?: StaffStatTone
}) {
  const alert = tone === 'alert'
  return (
    <div
      className={`flex min-w-0 flex-col gap-3 rounded-luna border p-5 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] ${
        alert ? 'border-luna-danger/40 bg-luna-danger-fill/40' : 'border-luna-line bg-luna-elevated/60'
      }`}
    >
      <div className="flex items-start justify-between gap-3 text-xs font-medium uppercase tracking-wider text-luna-body">
        <span>{label}</span>
        {badge ?? (icon && <Icon name={icon} className={`shrink-0 text-xl ${ICON_TONE[tone]}`} />)}
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={`luna-num text-2xl font-bold tracking-tight sm:text-[28px] ${VALUE_TONE[tone]}`}>{value ?? '–'}</span>
        {unit && <span className="text-sm font-medium text-luna-body">{unit}</span>}
      </p>
      {sub && <div className="flex flex-col gap-1 text-xs leading-5 text-luna-body">{sub}</div>}
    </div>
  )
}

/** Tiêu đề một khối nội dung trên dashboard */
export function StaffSectionHeading({
  id,
  title,
  text,
  count,
  icon,
  aside,
}: {
  id?: string
  title: ReactNode
  text?: ReactNode
  /** Nhãn đếm cạnh tiêu đề, vd. "12 kiện" */
  count?: ReactNode
  icon?: string
  aside?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id={id} className="flex items-center gap-2 text-xl font-semibold text-luna-text">
            {icon && <Icon name={icon} className="text-xl text-luna-primary" />}
            {title}
          </h2>
          {count != null && <span className="luna-num rounded-full border border-luna-line px-2.5 py-0.5 text-xs font-semibold text-luna-body">{count}</span>}
        </div>
        {text && <p className="mt-1 text-sm text-luna-body">{text}</p>}
      </div>
      {aside}
    </div>
  )
}
