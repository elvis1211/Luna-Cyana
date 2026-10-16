import type { CartItem } from './cart'

export interface DeliveryAddress { name: string; phone: string; street: string; city: string }
export type PaymentMethod = 'card' | 'paypal' | 'wallet' | 'vnpay'
export type DemoOutcome = 'success' | 'failed' | 'pending'
export interface CheckoutSession {
  id: string
  items: CartItem[]
  subtotal: number
  discount: number
  voucher: string | null
  tax: number
  createdAt: string
  expiresAt: string
  status: 'ready' | 'pending' | 'paid' | 'failed'
  orderId?: string
  delivery?: { address: DeliveryAddress; shippingId: string }
  receipt?: { total: number; shipping: number; method: PaymentMethod; paidAt?: string }
}
export interface PaymentInput {
  address: DeliveryAddress
  shippingId: string
  method: PaymentMethod
  expectedTotal: number
  outcome: DemoOutcome
  accepted: boolean
}
