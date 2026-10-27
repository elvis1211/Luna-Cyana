import type { ReactNode } from 'react'

export function SectionHeading({ step, title, subtitle }: { step: string; title: string; subtitle: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#F2CA50] text-xs font-bold text-neutral-950">
        {step}
      </span>
      <div>
        <h2 className="font-display text-xl text-stone-100">{title}</h2>
        <p className="mt-1 text-xs text-stone-500">{subtitle}</p>
      </div>
    </div>
  )
}

export function Field({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-stone-400">{label}</span>
      {children}
    </label>
  )
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
      <span>
        <span className="block text-sm font-medium text-stone-200">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-stone-500">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-[#F2CA50]"
      />
    </label>
  )
}

export function PreviewValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-md bg-neutral-950 p-3">
      <p className="text-[9px] uppercase tracking-wider text-stone-500">{label}</p>
      <p className="mt-1 truncate text-xs font-semibold text-[#F2CA50]">{value}</p>
    </div>
  )
}
