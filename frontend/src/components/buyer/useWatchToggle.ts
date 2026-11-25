import { useState } from 'react'
import { liveAuctionService } from '../../services/liveAuctionService'
import type { LiveAuctionItem } from '../../types/liveAuction'

/**
 * Nút trái tim (theo dõi phiên) cho thẻ lot của Buyer đã đăng nhập: cập nhật ngay trên thẻ, lỗi thì hoàn tác.
 * Trả hàm dựng prop `watch` cho AuctionCard.
 */
export function useWatchToggle() {
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})

  const toggle = async (auctionId: string, current: boolean) => {
    setOverrides((o) => ({ ...o, [auctionId]: !current }))
    try {
      if (current) await liveAuctionService.removeFromWatchlist(auctionId)
      else await liveAuctionService.addToWatchlist(auctionId)
    } catch {
      setOverrides((o) => ({ ...o, [auctionId]: current }))
    }
  }

  return (lot: LiveAuctionItem) => {
    const active = overrides[lot.auction_id] ?? lot.is_watchlisted
    return { active, onToggle: () => void toggle(lot.auction_id, active) }
  }
}
