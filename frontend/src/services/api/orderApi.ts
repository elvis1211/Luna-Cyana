import type { ApiOrder, OrderListParams, OrdersPage } from '../../types/order'
import { request, toQuery } from './httpClient'

// Buyer
export const list = (params?: OrderListParams) => request<OrdersPage>('GET', `/orders${toQuery({ page: 1, ...params })}`)
export const get = (orderId: string) => request<ApiOrder>('GET', `/orders/${encodeURIComponent(orderId)}`)
/** Buyer xác nhận đã nhận hàng: đơn hoàn tất ngay, không yêu cầu trả hàng được nữa */
export const confirmReceived = (orderId: string) =>
  request<{ order_id: string; order_status: string; receipt_confirmed_at: string }>('POST', `/orders/${encodeURIComponent(orderId)}/confirm-received`)

// Seller
export const sellerList = (params?: OrderListParams) => request<OrdersPage>('GET', `/seller/orders${toQuery({ page: 1, ...params })}`)
export const sellerGet = (orderId: string) => request<ApiOrder>('GET', `/seller/orders/${encodeURIComponent(orderId)}`)
