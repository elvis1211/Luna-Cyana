import type { Cart, CartRemoveResult, CartValidation, Voucher } from '../../types/cart'
import { request, toQuery } from './httpClient'

const root = '/carts'
export const list = (page = 1, size = 4) => request<Cart>('GET', `${root}/cart_list${toQuery({ page, size })}`)
export const count = () => request<{ total_items: number }>('GET', `${root}/count`)
export const add = (product_id: string, quantity = 1) => request<unknown>('POST', `${root}/items`, { product_id, quantity })
export const update = (id: string, quantity: number) => request<unknown>('PATCH', `${root}/items/${encodeURIComponent(id)}`, { quantity })
export const remove = (id: string) => request<CartRemoveResult>('DELETE', `${root}/items/${encodeURIComponent(id)}`)
export const removeSelected = () => request<CartRemoveResult>('DELETE', `${root}/items${toQuery({ selected: 'true' })}`)
export const select = (is_selected: boolean, cart_product_ids?: string[]) => request<unknown>('PATCH', `${root}/selection`, { is_selected, cart_product_ids })
export const vouchers = () => request<{ data: Voucher[] }>('GET', `${root}/vouchers`)
export const applyVoucher = (code: string) => request<unknown>('POST', `${root}/vouchers`, { code })
export const removeVoucher = () => request<unknown>('DELETE', `${root}/vouchers`)
export const notify = (id: string) => request<{ message: string }>('POST', `${root}/items/${encodeURIComponent(id)}/notify-restock`)
export const validate = () => request<CartValidation>('POST', `${root}/validate`)
