import type { AuctionDetail } from './auction'
import type { AutoBidDetail } from './autoBid'
import type { AuctionBidsResponse, NextMinimumBid } from './bid'
import type { DepositRequirement } from './deposit'

/** Event "update" của GET /bids/room/{auction_id}/stream — version tăng dần, dùng để bỏ qua dữ liệu cũ */
export interface AuctionRoomUpdate {
  version: number
  auction: AuctionDetail
  bids: AuctionBidsResponse
  /** null khi phiên không mở */
  next_minimum: NextMinimumBid | null
}

/** GET /bids/room/{auction_id} — toàn bộ dữ liệu sống của phòng đấu giá */
export interface AuctionRoom extends AuctionRoomUpdate {
  /** Private buyer order, excluded from public SSE/cache. */
  viewer_order?: import('../utils/auctionOutcome').ViewerOrder | null
  deposit: DepositRequirement | null
  auto_bid: AutoBidDetail | null
}

export interface RoomStreamHandlers {
  onUpdate: (update: AuctionRoomUpdate) => void
  /** Kết nối bị đóng hẳn (401, 429, 503...), trình duyệt sẽ không tự nối lại */
  onClosed: () => void
}
