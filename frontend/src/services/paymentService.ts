import { request } from './api/httpClient'
import { ApiError } from './apiError'
import type { CheckoutSession, DeliveryAddress, PaymentInput, PaymentOptions, ShippingOption } from '../types/payment'

const SESSION_KEY = 'nexus.checkout.id'
const REQUEST_KEY = 'nexus.checkout.request'
export const getPaymentOptions = () => request<PaymentOptions>('GET', '/payments/options')
export const applyPaymentVoucher = (id: string, code: string) => request<CheckoutSession>('PUT', `/payments/checkouts/${encodeURIComponent(id)}/voucher`, { code })
export const removePaymentVoucher = (id: string) => request<CheckoutSession>('DELETE', `/payments/checkouts/${encodeURIComponent(id)}/voucher`)
export const savePaymentAddress = (address: DeliveryAddress) => request<DeliveryAddress>('PUT', '/payments/address', address)

// Only opaque IDs are stored locally. Prices, receipts and ownership always come from the backend.
export async function getSession(): Promise<CheckoutSession | null> {
  const id = sessionStorage.getItem(SESSION_KEY)
  if (id) {
    try { return await request<CheckoutSession>('GET', `/payments/checkouts/${encodeURIComponent(id)}`) }
    catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error
      sessionStorage.removeItem(SESSION_KEY)
    }
  }
  const session = await request<CheckoutSession | null>('GET', '/payments/checkouts/current')
  if (session) sessionStorage.setItem(SESSION_KEY, session.id)
  return session
}
export const getGhtkQuote = (id: string, address: DeliveryAddress) =>
  request<ShippingOption>('POST', `/payments/checkouts/${encodeURIComponent(id)}/shipping-quote`, address)
export const getCheckoutStatus = (id: string) => request<CheckoutSession>('GET', `/payments/checkouts/${encodeURIComponent(id)}`)
export const getShipment = (id: string) => request<{ status: string; tracking_number: string | null; last_error: string | null }[]>('GET', `/payments/checkouts/${encodeURIComponent(id)}/shipment`)
export async function startCheckout(): Promise<CheckoutSession> {
  const key = sessionStorage.getItem(REQUEST_KEY) ?? crypto.randomUUID()
  sessionStorage.setItem(REQUEST_KEY, key)
  try {
    const session = await request<CheckoutSession>('POST', '/payments/checkouts', undefined, { 'Idempotency-Key': key })
    sessionStorage.setItem(SESSION_KEY, session.id)
    sessionStorage.removeItem(REQUEST_KEY)
    return session
  } catch (error) {
    // Retain the key on network/server failure to recover the same checkout on retry.
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) sessionStorage.removeItem(REQUEST_KEY)
    throw error
  }
}
export const submitPayment = (id: string, input: PaymentInput) =>
  request<CheckoutSession>('POST', `/payments/checkouts/${encodeURIComponent(id)}/pay`, input)
