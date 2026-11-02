// Gọi API thật — Endpoint: /api/v1/staff/auctions (kiểm duyệt đấu giá)
import type {
  AuctionReview,
  AuctionReviewDetail,
  AuctionReviewListParams,
  AuctionReviewListResponse,
  AuctionReviewSummary,
} from '../../types/staffAuction'
import { request, toQuery } from './httpClient'

export const listAuctions = (params?: AuctionReviewListParams) =>
  request<AuctionReviewListResponse>('GET', `/staff/auctions${toQuery({ ...params })}`)

export const getSummary = () => request<AuctionReviewSummary>('GET', '/staff/auctions/summary')

export const getAuction = (auctionId: string) =>
  request<AuctionReviewDetail>('GET', `/staff/auctions/${encodeURIComponent(auctionId)}`)

export const approveAuction = (auctionId: string) =>
  request<AuctionReview>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/approve`)

export const rejectAuction = (auctionId: string, reason: string) =>
  request<AuctionReview>('POST', `/staff/auctions/${encodeURIComponent(auctionId)}/reject`, { reason })
