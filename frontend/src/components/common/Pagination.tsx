import { Icon } from './Icon'

/** Trả về dãy trang rút gọn: 1 … 4 5 6 … 12 (số 0 = dấu …) */
function pageList(page: number, total: number): number[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const set = new Set([1, total, page - 1, page, page + 1])
  const sorted = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  const out: number[] = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(0)
    out.push(p)
  })
  return out
}

const base =
  'grid size-9 place-items-center rounded-lg border text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-luna-primary/60'
const idle = `${base} border-luna-elevated/60 bg-luna-card text-luna-muted hover:border-luna-primary/60 hover:text-luna-text`
const disabled = 'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-luna-elevated/60 disabled:hover:text-luna-muted'

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label="Pagination" className="flex justify-center gap-2">
      <button
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className={`${idle} ${disabled}`}
      >
        <Icon name="chevron_left" className="text-xl" />
      </button>

      {pageList(page, totalPages).map((p, i) =>
        p === 0 ? (
          <span key={`gap-${i}`} className="grid size-9 place-items-center text-sm text-luna-muted">
            …
          </span>
        ) : (
          <button
            key={p}
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onChange(p)}
            className={
              p === page
                ? `${base} border-luna-primary bg-luna-primary font-semibold text-luna-on-primary`
                : idle
            }
          >
            {p}
          </button>
        ),
      )}

      <button
        aria-label="Next page"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        className={`${idle} ${disabled}`}
      >
        <Icon name="chevron_right" className="text-xl" />
      </button>
    </nav>
  )
}
