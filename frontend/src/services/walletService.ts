import { request } from './api/httpClient'
import { ApiError } from './apiError'
import { USE_MOCK } from './config'
import * as mock from './mock-api/walletMock'

export interface WalletTopup {
  reference: string
  amount: number
  status: 'PENDING' | 'SUCCESS' | 'FAILED'
  paymentUrl: string
  createdAt: string
  expiresAt: string
  paidAt: string | null
}
export interface BuyerWallet {
  balance: number
  heldBalance: number
  status: string
  topupEnabled: boolean
  topups: WalletTopup[]
}

/** Giới hạn mỗi lần nạp (BR-WAL-02) */
export const TOPUP_MIN = 10_000
export const TOPUP_MAX = 50_000_000

export const getWallet = () => (USE_MOCK ? mock.getWallet() : request<BuyerWallet>('GET', '/wallet'))
/** base: '/wallet' cho Buyer, '/seller/wallet' cho Seller (Seller nạp để trả phí ký gửi, phí gửi trả) */
export const processTopupReturn = (fields: Record<string, string>, base = '/wallet') =>
  USE_MOCK ? mock.processTopupReturn(fields) : request<WalletTopup>('POST', `${base}/topups/return`, fields)

// Keep an uncertain request's amount and key together; a network retry cannot create a second top-up.
export async function createTopup(amount: number, userId: string, base = '/wallet'): Promise<WalletTopup> {
  const storageKey = `nexus.wallet.topup.request.${base}.${userId}.${amount}`
  const saved = sessionStorage.getItem(storageKey)
  const key = saved ?? crypto.randomUUID()
  sessionStorage.setItem(storageKey, key)
  try {
    const result = USE_MOCK
      ? await mock.createTopupRequest(amount, key)
      : await request<WalletTopup>('POST', `${base}/topups`, { amount }, { 'Idempotency-Key': key })
    sessionStorage.removeItem(storageKey)
    return result
  } catch (error) {
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) sessionStorage.removeItem(storageKey)
    throw error
  }
}
