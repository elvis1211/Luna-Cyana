import { Icon } from '../common/Icon'

export const sideLabelCls = 'mb-1.5 block text-xs font-medium uppercase tracking-[0.12em] text-(--nx-text-subtle)'

/** Dropdown tối màu của thanh lọc (native <select> để dùng tốt cả trên mobile) */
export function FilterSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
  showLabel = false,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  className?: string
  showLabel?: boolean
}) {
  return (
    <label className={`relative block ${className}`}>
      <span className={showLabel ? sideLabelCls : 'sr-only'}>{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-white/5 bg-(--nx-neutral)/70 pl-4 pr-10 text-sm font-medium text-(--nx-text) outline-none transition [color-scheme:dark] hover:border-(--nx-outline) focus:border-(--nx-primary)/60"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-(--nx-text-subtle)" />
    </label>
  )
}
