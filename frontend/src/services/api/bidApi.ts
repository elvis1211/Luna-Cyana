// Gọi API thật — Endpoint: /api/v1/bids
import type { BidSummary, MyBidsParams, MyBidsResponse } from '../../types/bid'
import { request, toQuery } from './httpClient'

/** GET /bids/me?status=&keyword=&page=&size= */
export const myBids = (params?: MyBidsParams) =>
  request<MyBidsResponse>('GET', `/bids/me${toQuery({ ...params })}`)

/** GET /bids/me/summary */
export const mySummary = () => request<BidSummary>('GET', '/bids/me/summary')
