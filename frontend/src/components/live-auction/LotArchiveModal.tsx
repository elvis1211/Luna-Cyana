import { useEffect, useState, type ReactNode } from 'react'
import { liveAuctionService } from '../../services/liveAuctionService'
import { getErrorMessage } from '../../services/apiError'
import { formatAddedDate, formatUsd } from '../../utils/format'
import { Alert } from '../common/Alert'
import { Icon } from '../common/Icon'
import type { AuctionResult, LiveAuctionItem } from '../../types/liveAuction'

/** Kết quả lot đã kết thúc — GET /auction/auction_result/{auctionId} */
export function LotArchiveModal({ item, onClose }: { item: LiveAuctionItem; onClose: () => void }) {
  const [state, setState] = useState<{ result?: AuctionResult; error?: string }>({})

  useEffect(() => {
    let alive = true
    liveAuctionService
      .result(item.auction_id)
      .then((result) => alive && setState({ result }))
      .catch((err: unknown) => alive && setState({ error: getErrorMessage(err) }))
    return () => {
      alive = false
    }
  }, [item.auction_id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const { result, error } = state
  const row = (label: string, value: ReactNode) => (
    <div className="flex items-center justify-between border-b border-white/5 py-2.5 text-sm last:border-0">
      <span className="text-(--nx-text-subtle)">{label}</span>
      <span className="font-medium text-(--nx-text)">{value}</span>
    </div>
  )

  return (
    <div className="fixed inset-0 z-40 grid grid-cols-[minmax(0,1fr)] place-items-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lot-archive-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-xl border border-(--nx-outline) bg-(--nx-surface) shadow-2xl shadow-black/60"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/5 px-5 py-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-[0.12em] text-(--nx-text-subtle)">
              Lot #{item.lot_number} • Archive
            </div>
            <h2 id="lot-archive-title" className="mt-1 font-display text-xl leading-7 text-(--nx-text)">
              {item.product_name}
            </h2>
          </div>
          <button onClick={onClose} aria-label="Đóng" className="grid size-8 shrink-0 place-items-center rounded-full text-(--nx-text-subtle) transition hover:bg-white/5 hover:text-(--nx-text)">
            <Icon name="close" className="text-xl" />
          </button>
        </div>

        <div className="px-5 py-4">
          {error && <Alert>{error}</Alert>}
          {!result && !error && <p className="py-8 text-center text-sm text-(--nx-text-subtle)">Đang tải kết quả…</p>}
          {result && (
            <>
              <div className="mb-3 rounded-lg bg-(--nx-neutral)/70 px-4 py-3">
                <div className="text-xs text-(--nx-text-subtle)">Giá chốt</div>
                <div className="font-display text-3xl tabular-nums text-(--nx-primary)">{formatUsd(result.hammer_price)}</div>
              </div>
              {row('Người thắng', result.winner_alias)}
              {row('Số lượt đặt giá', result.total_bids)}
              {row(
                'Reserve',
                <span className={result.reserve_met ? 'text-emerald-400' : 'text-(--nx-error)'}>{result.reserve_met ? 'Met' : 'Không đạt'}</span>,
              )}
              {row('Concluded', formatAddedDate(result.ended_at))}
              {row('Settlement', result.settlement_status.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()))}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
