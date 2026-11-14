// Gọi API thật — Hồ sơ công khai người bán (API đề xuất, chưa có trong API_LIST v0.6)
import type { PublicSellerProfile } from '../../types/sellerPublic'
import { request } from './httpClient'

export const getSellerProfile = (sellerId: string) => request<PublicSellerProfile>('GET', `/sellers/${encodeURIComponent(sellerId)}/profile`)
