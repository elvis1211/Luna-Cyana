import { Icon } from '../common/Icon'

export function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-white/10 bg-stone-900/50 px-6 py-20 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-amber-400/10 text-amber-400">
        <Icon name="search_off" className="text-3xl" />
      </span>
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-2xl text-stone-100">No lots match your filters</h2>
        <p className="max-w-md text-sm leading-6 text-stone-400">
          Try broadening the price range, choosing another category, or clearing your search to explore the full
          catalogue of curated lots.
        </p>
      </div>
      <button
        onClick={onReset}
        className="mt-2 flex h-10 items-center gap-2 rounded-md bg-amber-400 px-5 text-sm font-semibold text-yellow-950 transition hover:bg-amber-300"
      >
        <Icon name="restart_alt" className="text-base" /> Reset all filters
      </button>
    </div>
  )
}
