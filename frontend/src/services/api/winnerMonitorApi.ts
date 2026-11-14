// Gọi API thật — Theo dõi người thắng thanh toán (API đề xuất, chưa có trong API_LIST v0.6). Chỉ đọc.
import type { WinnerDetail, WinnerMonitorList, WinnerMonitorParams } from '../../types/winnerMonitor'
import { request, toQuery } from './httpClient'

export const listWinnerPayments = (params: WinnerMonitorParams = {}) =>
  request<WinnerMonitorList>('GET', `/admin/winner-payments${toQuery({ ...params })}`)

export const getWinnerPayment = (auctionId: string) => request<WinnerDetail>('GET', `/admin/winner-payments/${encodeURIComponent(auctionId)}`)
