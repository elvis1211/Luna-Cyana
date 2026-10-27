import { request } from './api/httpClient'
import { ApiError } from './apiError'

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
export const getWallet = () => request<BuyerWallet>('GET', '/wallet')

// Keep an uncertain request's amount and key together; a network retry cannot create a second top-up.
export async function createTopup(amount: number, userId: string): Promise<WalletTopup> {
  const storageKey = `nexus.wallet.topup.request.${userId}`
  const saved = sessionStorage.getItem(storageKey)
  const pending: { key: string; amount: number } = saved ? JSON.parse(saved) : { key: crypto.randomUUID(), amount }
  if (pending.amount !== amount) throw new Error(`A previous ${pending.amount.toLocaleString()} VND request is unresolved. Retry that amount first.`)
  sessionStorage.setItem(storageKey, JSON.stringify(pending))
  try {
    const result = await request<WalletTopup>('POST', '/wallet/topups', { amount }, { 'Idempotency-Key': pending.key })
    sessionStorage.removeItem(storageKey)
    return result
  } catch (error) {
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) sessionStorage.removeItem(storageKey)
    throw error
  }
}
