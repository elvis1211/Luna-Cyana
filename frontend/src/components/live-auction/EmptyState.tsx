import { Icon } from '../common/Icon'

export function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-(--nx-outline) bg-(--nx-surface)/50 px-6 py-20 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-(--nx-primary)/10 text-(--nx-primary)">
        <Icon name="search_off" className="text-3xl" />
      </span>
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-2xl text-(--nx-text)">No lots match your filters</h2>
        <p className="max-w-md text-sm leading-6 text-(--nx-text-muted)">
          Try broadening the price range, choosing another category, or clearing your search to explore the full
          catalogue of curated lots.
        </p>
      </div>
      <button
        onClick={onReset}
        className="mt-2 flex h-10 items-center gap-2 rounded-md bg-(--nx-primary) px-5 text-sm font-medium text-(--nx-on-primary) transition hover:bg-(--nx-secondary)"
      >
        <Icon name="restart_alt" className="text-base" /> Reset all filters
      </button>
    </div>
  )
}
