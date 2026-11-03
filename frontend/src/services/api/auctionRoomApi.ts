// Gọi API thật — Endpoint: /api/v1/bids/room
import type { AuctionRoom, AuctionRoomUpdate, RoomStreamHandlers } from '../../types/auctionRoom'
import { API_BASE_URL } from '../config'
import { request } from './httpClient'

/** GET /bids/room/{auction_id} */
export const room = (auctionId: string) =>
  request<AuctionRoom>('GET', `/bids/room/${encodeURIComponent(auctionId)}`)

/** GET /bids/room/{auction_id}/stream (SSE) — trả về hàm đóng kết nối */
export function openStream(auctionId: string, handlers: RoomStreamHandlers): () => void {
  const source = new EventSource(`${API_BASE_URL}/bids/room/${encodeURIComponent(auctionId)}/stream`, {
    withCredentials: true,
  })
  source.addEventListener('update', (e) => {
    handlers.onUpdate(JSON.parse((e as MessageEvent<string>).data) as AuctionRoomUpdate)
  })
  // Mất mạng: readyState = CONNECTING, trình duyệt tự nối lại. Chỉ CLOSED mới cần xử lý.
  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED) handlers.onClosed()
  }
  return () => source.close()
}
