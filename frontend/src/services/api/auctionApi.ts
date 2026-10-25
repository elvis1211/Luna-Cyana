// Gọi API thật — Endpoint: /api/v1/auction
import type { AuctionDetail, AuctionListParams, AuctionListResponse, HomeStats, RecentResultsResponse } from '../../types/auction'
import { request, toQuery } from './httpClient'

export const list = (params?: AuctionListParams) =>
  request<AuctionListResponse>('GET', `/auction/auction_list${toQuery({ ...params })}`)

export const detail = (auctionId: string) =>
  request<AuctionDetail>('GET', `/auction/auction_detail/${encodeURIComponent(auctionId)}`)

/** GET /auction/recent_results — các lot đã bán gần nhất (limit 1–12) */
export const recentResults = (limit = 4) =>
  request<RecentResultsResponse>('GET', `/auction/recent_results${toQuery({ limit })}`)

/** POST /auction/{auctionId}/view — ghi lượt xem lot (tín hiệu View Count cho Trending Lots), trả 204 */
export const recordView = (auctionId: string) =>
  request<void>('POST', `/auction/${encodeURIComponent(auctionId)}/view`)

/** GET /auction/home_stats — thanh thống kê cuối trang chủ */
export const homeStats = () => request<HomeStats>('GET', '/auction/home_stats')
