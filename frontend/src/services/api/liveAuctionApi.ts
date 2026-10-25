// Gọi API thật cho trang Live Auctions
// Endpoint: /api/v1/auction, /api/v1/category, /api/v1/watchlist
import type {
  AuctionResult,
  AuctionTabCounts,
  CategoryListResponse,
  LiveAuctionFilters,
  LiveAuctionListParams,
  LiveAuctionListResponse,
  WatchlistMutationResponse,
  WatchlistResponse,
} from '../../types/liveAuction'
import { request, toQuery } from './httpClient'

/** GET /auction/auction_list — lọc theo tab, keyword, danh mục, giá, tình trạng; sắp xếp; phân trang */
export const list = (params?: LiveAuctionListParams) =>
  request<LiveAuctionListResponse>('GET', `/auction/auction_list${toQuery({ ...params })}`)

/** GET /auction/trending_lots — top lot đang LIVE theo Trending Score (limit 1–12), điểm cao trước */
export const trendingLots = (limit = 6) =>
  request<LiveAuctionListResponse>('GET', `/auction/trending_lots${toQuery({ limit })}`)

/** GET /auction/auction_tabs — số lượng cho các tab, nhận cùng bộ filter với /auction_list */
export const tabCounts = (filters?: LiveAuctionFilters) =>
  request<AuctionTabCounts>('GET', `/auction/auction_tabs${toQuery({ ...filters })}`)

/** GET /auction/auction_result/{auctionId} — nút View Lot Archive */
export const result = (auctionId: string) =>
  request<AuctionResult>('GET', `/auction/auction_result/${encodeURIComponent(auctionId)}`)

/** GET /category/category_list — dropdown All Categories */
export const categories = () =>
  request<CategoryListResponse>('GET', `/category/category_list${toQuery({ status: 'ACTIVE', page: 1, size: 100 })}`)

/** GET /watchlist/ */
export const watchlist = (params?: { status?: string; page?: number; size?: number }) =>
  request<WatchlistResponse>('GET', `/watchlist/${toQuery({ ...params })}`)

/** POST /watchlist/ — icon bookmark trên thẻ lot */
export const addToWatchlist = (auctionId: string) =>
  request<WatchlistMutationResponse>('POST', '/watchlist/', { auction_id: auctionId })

/** DELETE /watchlist/{auction_id} */
export const removeFromWatchlist = (auctionId: string) =>
  request<WatchlistMutationResponse>('DELETE', `/watchlist/${encodeURIComponent(auctionId)}`)
