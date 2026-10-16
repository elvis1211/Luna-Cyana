import { Icon } from '../common/Icon'

/** Dropdown tối màu của thanh lọc (native <select> để dùng tốt cả trên mobile) */
export function FilterSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-white/5 bg-neutral-950/70 pl-4 pr-10 font-display text-sm font-semibold text-stone-100 outline-none transition [color-scheme:dark] hover:border-white/10 focus:border-amber-400/60"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-stone-400" />
    </label>
  )
}
