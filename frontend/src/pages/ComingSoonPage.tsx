import { Link, useParams } from 'react-router-dom'

export function ComingSoonPage() {
  const { auctionId } = useParams()
  return (
 <div className="grid min-h-screen place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-luna-primary">AUCTION {auctionId}</span>
        <h1 className="font-display text-4xl text-luna-text">Tính năng sắp ra mắt</h1>
        <Link to="/" className="text-xs font-semibold uppercase tracking-wide text-luna-primary underline">Về trang chủ</Link>
      </div>
    </div>
  )
}
