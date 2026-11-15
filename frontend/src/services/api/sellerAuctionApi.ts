// Gọi API thật — Endpoint: /api/v1/auction (phần dành cho Seller)
// LƯU Ý: 2 endpoint dưới đây chưa có trong API_LIST_FULL.md — cần BE bổ sung.
import type {
  SellerAuctionListParams,
  SellerAuctionListResponse,
  SellerAuctionSummary,
  SellerAuction,
  SellerAuctionUpsertPayload,
} from '../../types/sellerAuction'
import { request, toQuery } from './httpClient'

/** GET /auction/my_auction_list?tab=&sort=&page=&size= */
export const myAuctions = (params?: SellerAuctionListParams) =>
  request<SellerAuctionListResponse>('GET', `/auction/my_auction_list${toQuery({ ...params })}`)

/** GET /auction/my_auction_summary */
export const mySummary = () => request<SellerAuctionSummary>('GET', '/auction/my_auction_summary')

export const createAuction = (payload: SellerAuctionUpsertPayload, status: 'DRAFT' | 'SCHEDULED') =>
  request<SellerAuction>('POST', '/auction/create_auction', { ...payload, status })

export const updateAuction = (auctionId: string, payload: SellerAuctionUpsertPayload, status: 'DRAFT' | 'SCHEDULED') =>
  request<SellerAuction>('PUT', `/auction/update_auction/${encodeURIComponent(auctionId)}`, { ...payload, status })

/** GET /auction/{auctionId}/detail */
export const getAuctionDetail = (auctionId: string) =>
  request<SellerAuction>('GET', `/auction/${encodeURIComponent(auctionId)}/detail`)

/** PATCH /auction/cancel_auction/{auctionId} — huỷ khi còn DRAFT / SCHEDULED hoặc chưa có lượt đặt giá hợp lệ; bắt buộc lý do (≤ 500 ký tự) */
export const cancelAuction = (auctionId: string, reason: string) =>
  request<SellerAuction>('PATCH', `/auction/cancel_auction/${encodeURIComponent(auctionId)}`, { reason })
