import type { ReactNode } from 'react'
export function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-lg bg-luna-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="nx-title font-display text-lg font-semibold text-luna-text">{title}</h3>
        {aside && <div className="text-xs text-luna-muted">{aside}</div>}
      </div>
      {children}
    </section>
  )
}

/** Khu vực Nexus chưa ghi nhận dữ liệu: nói rõ lý do, không hiện số */
export function NotTracked({ title, reason }: { title: string; reason: string }) {
  return (
    <Panel title={title} aside="Chưa ghi nhận">
      <p className="text-sm text-luna-muted">{reason}</p>
    </Panel>
  )
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="font-display text-2xl text-luna-text">{children}</h2>
      <span aria-hidden className="nx-stroke mt-1 w-24" />
    </div>
  )
}

/** Một số liệu phụ trong khung: nhãn nhỏ, số serif */
export function Figure({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-luna-muted">{label}</dt>
      <dd className="font-display text-xl font-semibold leading-snug text-luna-text">{value}</dd>
      {note && <dd className="text-xs text-luna-muted">{note}</dd>}
    </div>
  )
}
