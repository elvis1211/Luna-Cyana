// Gọi API thật — Endpoint: /api/v1/user/addresses
import type { AddressPayload, SavedAddress } from '../../types/address'
import { request } from './httpClient'

const base = '/user/addresses'
const path = (id: string) => `${base}/${encodeURIComponent(id)}`

export const listAddresses = async (): Promise<SavedAddress[]> =>
  (await request<{ data: SavedAddress[] }>('GET', base)).data

export const createAddress = async (payload: AddressPayload): Promise<SavedAddress> =>
  (await request<{ message: string; address: SavedAddress }>('POST', base, payload)).address

export const updateAddress = async (id: string, payload: AddressPayload): Promise<SavedAddress> =>
  (await request<{ message: string; address: SavedAddress }>('PUT', path(id), payload)).address

export const setDefaultAddress = async (id: string): Promise<void> => {
  await request<{ message: string; address_id: string }>('PATCH', `${path(id)}/default`)
}

export const deleteAddress = async (id: string): Promise<void> => {
  await request<{ message: string; address_id: string }>('DELETE', path(id))
}
