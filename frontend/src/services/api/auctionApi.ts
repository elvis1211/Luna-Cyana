// Gọi API thật — Endpoint: /api/v1/auction
import type { AuctionDetail, AuctionListParams, AuctionListResponse } from '../../types/auction'
import { request, toQuery } from './httpClient'

export const list = (params?: AuctionListParams) =>
  request<AuctionListResponse>('GET', `/auction/auction_list${toQuery({ ...params })}`)

export const detail = (auctionId: string) =>
  request<AuctionDetail>('GET', `/auction/auction_detail/${encodeURIComponent(auctionId)}`)
