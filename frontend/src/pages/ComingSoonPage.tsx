import { Link, useParams } from 'react-router-dom'

export function ComingSoonPage() {
  const { auctionId } = useParams()
  return (
    <div className="grid min-h-screen place-items-center bg-neutral-900 p-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-amber-300">AUCTION {auctionId}</span>
        <h1 className="font-display text-4xl text-stone-200">Auction room coming soon</h1>
        <Link to="/" className="text-xs font-semibold uppercase tracking-wide text-amber-300 underline">Back to home</Link>
      </div>
    </div>
  )
}
