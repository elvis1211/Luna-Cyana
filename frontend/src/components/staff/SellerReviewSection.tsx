import type { AuctionSellerInfo } from '../../types/staffAuction'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-widest text-stone-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-stone-200">{value}</dd>
    </div>
  )
}

/** Thông tin seller cho staff: chỉ hiện số liệu BE trả về, không tự tính điểm uy tín. */
export function SellerReviewSection({ seller }: { seller: AuctionSellerInfo | null }) {
  return (
    <section aria-labelledby="seller-review-heading" className="border-t border-white/10 pt-5">
      <h2 id="seller-review-heading" className="text-xs font-semibold uppercase tracking-widest text-stone-500">
        Seller
      </h2>
      {seller ? (
        <>
          <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Name" value={seller.name ?? 'Unknown'} />
            <Stat
              label="Rating"
              value={
                seller.rating_score != null
                  ? `${seller.rating_score.toFixed(1)} / 5 (${seller.rating_count} ${seller.rating_count === 1 ? 'rating' : 'ratings'})`
                  : 'No ratings yet'
              }
            />
            <Stat label="Total auctions" value={String(seller.total_auctions)} />
            <Stat label="Cancelled auctions" value={String(seller.cancelled_auctions)} />
          </dl>
          <p className="mt-3 text-xs leading-5 text-stone-500">
            Total auctions includes this one, so a first-time seller shows 1. No reputation score is available yet.
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-stone-400">Seller information is unavailable for this auction.</p>
      )}
    </section>
  )
}
