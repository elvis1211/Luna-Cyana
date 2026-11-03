import { useEffect } from 'react'
import { auctionRoomService } from '../services/auctionRoomService'
import type { AuctionRoomUpdate } from '../types/auctionRoom'

const BASE_RETRY_MS = 3_000
const MAX_RETRY_MS = 30_000

/**
 * Nhận giá mới của phòng đấu giá qua SSE khi tab đang hiển thị; tab ẩn thì đóng kết nối để không tốn tài nguyên.
 * Hai trường hợp gọi onResync để lấy lại toàn bộ dữ liệu:
 *  - Quay lại tab (có thể đã lỡ các lần đổi giá).
 *  - Kết nối bị đóng hẳn: đồng thời lấy lại access token hết hạn qua httpClient, rồi thử nối lại, chờ lâu dần tới 30 giây.
 * onUpdate và onResync phải ổn định (useCallback) để không nối lại liên tục.
 */
export function useAuctionRoomStream(
  auctionId: string,
  enabled: boolean,
  onUpdate: (update: AuctionRoomUpdate) => void,
  onResync: () => void,
) {
  useEffect(() => {
    if (!enabled) return
    let closeStream: (() => void) | null = null
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let failures = 0

    const disconnect = () => {
      closeStream?.()
      closeStream = null
      clearTimeout(retryTimer)
    }

    const connect = () => {
      if (document.hidden) return
      closeStream = auctionRoomService.openStream(auctionId, {
        onUpdate: (update) => {
          failures = 0
          onUpdate(update)
        },
        onClosed: () => {
          disconnect()
          onResync()
          const delay = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * 2 ** failures++)
          retryTimer = setTimeout(connect, delay * (0.75 + Math.random() / 2)) // lệch thời gian để không nối lại cùng lúc
        },
      })
    }

    const onVisibilityChange = () => {
      disconnect()
      if (!document.hidden) {
        onResync()
        connect()
      }
    }

    connect()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      disconnect()
    }
  }, [auctionId, enabled, onUpdate, onResync])
}
