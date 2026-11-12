import { useEffect, useState } from 'react'
import { liveAuctionService } from '../../services/liveAuctionService'
import { getErrorMessage } from '../../services/apiError'
import type { AuctionTabCounts, Category, LiveAuctionItem } from '../../types/liveAuction'
import { sortByDesignOrder } from './lunaHomeData'

/** Một khối dữ liệu của trang: đang tải, có dữ liệu, hoặc lỗi (mỗi section xử lý riêng, lỗi khối này không làm hỏng khối khác). */
export interface Slice<T> {
  data: T | null
  loading: boolean
  error: string
}

const pending = <T,>(): Slice<T> => ({ data: null, loading: true, error: '' })

function settle<T>(r: PromiseSettledResult<T>): Slice<T> {
  return r.status === 'fulfilled'
    ? { data: r.value, loading: false, error: '' }
    : { data: null, loading: false, error: getErrorMessage(r.reason) }
}

export interface GuestHomeData {
  categories: Slice<Category[]>
  tabs: Slice<AuctionTabCounts>
  featured: Slice<LiveAuctionItem[]>
  live: Slice<LiveAuctionItem[]>
  upcoming: Slice<LiveAuctionItem[]>
  endingSoon: Slice<LiveAuctionItem[]>
}

/**
 * Dữ liệu thật cho trang chủ khách — chỉ dùng các endpoint permitAll (SecurityConfig.PUBLIC_ENDPOINTS):
 * category_list, auction_tabs, trending_lots, auction_list.
 */
export function useGuestHomeData(): GuestHomeData {
  const [state, setState] = useState<GuestHomeData>({
    categories: pending(),
    tabs: pending(),
    featured: pending(),
    live: pending(),
    upcoming: pending(),
    endingSoon: pending(),
  })

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([
      liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)),
      liveAuctionService.tabCounts(),
      liveAuctionService.trendingLots(4).then((r) => r.items),
      liveAuctionService.list({ tab: 'LIVE_NOW', sort: 'MOST_BIDS', page: 1, page_size: 2 }).then((r) => r.items),
      liveAuctionService.list({ tab: 'UPCOMING', page: 1, page_size: 3 }).then((r) => r.items),
      liveAuctionService.list({ tab: 'ENDING_SOON', sort: 'ENDING_SOONEST', page: 1, page_size: 2 }).then((r) => r.items),
    ]).then(([categories, tabs, featured, live, upcoming, endingSoon]) => {
      if (cancelled) return
      setState({
        categories: settle(categories),
        tabs: settle(tabs),
        featured: settle(featured),
        live: settle(live),
        upcoming: settle(upcoming),
        endingSoon: settle(endingSoon),
      })
    })
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
