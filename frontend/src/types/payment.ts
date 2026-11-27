import type { CartItem } from './cart'

export interface DeliveryAddress { name: string; phone: string; street: string; city: string; district?: string; ward?: string }
export type PaymentMethod = 'card' | 'paypal' | 'wallet' | 'vnpay'
/** One GHN parcel per vault; all parcels go to the same delivery address. */
export interface ShippingParcel { warehouse: string; fee: number }
export interface ShippingOption { id: string; name: string; days: string; fee: number | null; enabled?: boolean; parcels?: ShippingParcel[] }
export interface PaymentOptions {
  walletBalance: number
  shippingOptions: ShippingOption[]
  methods: { id: PaymentMethod; enabled: boolean; description: string }[]
  address: DeliveryAddress | null
}
export interface CheckoutSession {
  id: string
  items: CartItem[]
  subtotal: number
  discount: number
  voucher: string | null
  tax: number
  depositCredit: number
  createdAt: string
  expiresAt: string
  status: 'ready' | 'pending' | 'paid' | 'failed'
  orderId?: string
  paymentUrl?: string
  pendingTotal?: number
  pendingShipping?: number
  delivery?: { address: DeliveryAddress; shippingId: string }
  receipt?: { total: number; shipping: number; method: PaymentMethod; paidAt?: string; paymentId: string; depositApplied: number }
}
export interface PaymentInput {
  address: DeliveryAddress
  shippingId: string
  method: PaymentMethod
  expectedTotal: number
  accepted: boolean
}
