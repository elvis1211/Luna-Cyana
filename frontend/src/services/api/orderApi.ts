import type { ApiOrder, OrderListParams, OrdersPage } from '../../types/order'
import { request, toQuery } from './httpClient'

// Buyer
export const list = (params?: OrderListParams) => request<OrdersPage>('GET', `/orders${toQuery({ page: 1, ...params })}`)
export const get = (orderId: string) => request<ApiOrder>('GET', `/orders/${encodeURIComponent(orderId)}`)

// Seller
export const sellerList = (params?: OrderListParams) => request<OrdersPage>('GET', `/seller/orders${toQuery({ page: 1, ...params })}`)
export const sellerGet = (orderId: string) => request<ApiOrder>('GET', `/seller/orders/${encodeURIComponent(orderId)}`)
