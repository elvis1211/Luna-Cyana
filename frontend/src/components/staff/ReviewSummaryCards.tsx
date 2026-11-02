import { useEffect, useState } from 'react'
import { Alert } from '../common/Alert'
import { getErrorMessage } from '../../services/apiError'
import { staffAuctionService } from '../../services/staffAuctionService'
import type { AuctionReviewSummary } from '../../types/staffAuction'

/** Số liệu kiểm duyệt thật từ backend, dùng ở dashboard Staff và Admin. */
export function ReviewSummaryCards() {
  const [summary, setSummary] = useState<AuctionReviewSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    staffAuctionService
      .getSummary()
      .then((data) => active && setSummary(data))
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [])

  if (error) return <Alert>Could not load review numbers. {error}</Alert>

  const cards = [
    { label: 'Waiting for review', value: summary?.pending_review },
    { label: 'Approved today', value: summary?.approved_today },
    { label: 'Rejected today', value: summary?.rejected_today },
  ]
  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map((card) => (
        <div key={card.label} className="rounded-xl border border-zinc-800/60 bg-stone-900 p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">{card.label}</p>
          <p className="mt-3 font-display text-5xl font-medium text-stone-100">{card.value ?? '–'}</p>
        </div>
      ))}
    </section>
  )
}
