// MOCK API — Phòng đấu giá (dùng khi VITE_USE_MOCK_API=true)
// Mô phỏng: GET /bids/room/{auction_id} và SSE /stream bằng cách đọc lại dữ liệu mock định kỳ
import type { AuctionRoom, RoomStreamHandlers } from '../../types/auctionRoom'
import { detail } from './auctionMock'
import { get as getAutoBid } from './autoBidMock'
import { history, nextMinimum } from './bidMock'
import { requirement } from './depositMock'

const STREAM_INTERVAL_MS = 10_000

export async function room(auctionId: string): Promise<AuctionRoom> {
  const auction = await detail(auctionId)
  const [bids, next_minimum, deposit, auto_bid] = await Promise.all([
    history(auctionId, { page: 1, size: 50 }),
    nextMinimum(auctionId).catch(() => null),
    requirement(auctionId).catch(() => null),
    getAutoBid(auctionId).catch(() => null),
  ])
  return { version: Date.now(), auction, bids, next_minimum, deposit, auto_bid }
}

export function openStream(auctionId: string, handlers: RoomStreamHandlers): () => void {
  const id = setInterval(() => {
    room(auctionId).then(handlers.onUpdate).catch(() => undefined)
  }, STREAM_INTERVAL_MS)
  return () => clearInterval(id)
}
