export function FormHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-amber-300" />
        <span className="text-xs font-semibold uppercase tracking-wide text-amber-300">{eyebrow}</span>
      </div>
      <h1 className="font-display text-4xl font-normal leading-12 text-stone-200">{title}</h1>
      <p className="text-sm leading-5 text-stone-300">{subtitle}</p>
    </div>
  )
}
