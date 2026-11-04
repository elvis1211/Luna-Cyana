// import type { DeliveryAddress } from '../types/payment'
// import { savePaymentAddress } from './paymentService'

// export function isValidAddress(value: DeliveryAddress) {
//   return !!value.name.trim() && value.name.trim().length <= 150
//     && !!value.street.trim() && value.street.trim().length <= 255
//     && !!value.city.trim() && value.city.trim().length <= 100
//     && /^[+\d][\d\s().-]{7,19}$/.test(value.phone.trim())
// }
// export async function saveDeliveryAddress(address: DeliveryAddress) {
//   if (!isValidAddress(address)) throw new Error('Please complete your delivery address before saving.')
//   return savePaymentAddress(address)
// }
