import type { DeliveryAddress } from '../types/payment'

function storageKey() {
  const buyer = sessionStorage.getItem('nexus_mock_session') ?? 'guest'
  return `nexus.mock.delivery-address.v1:${buyer}`
}

export function isValidAddress(value: DeliveryAddress) {
  return !!value.name.trim() && !!value.street.trim() && !!value.city.trim()
    && /^[+\d][\d\s().-]{7,19}$/.test(value.phone.trim())
}

export function loadSavedAddress(): DeliveryAddress | null {
  try {
    const raw = localStorage.getItem(storageKey())
    if (!raw) return null
    const value = JSON.parse(raw)
    if (!value || !['name', 'phone', 'street', 'city'].every(key => typeof value[key] === 'string')) return null
    return isValidAddress(value) ? value : null
  } catch { return null }
}

export function saveDeliveryAddress(address: DeliveryAddress) {
  if (!isValidAddress(address)) throw new Error('Please complete your delivery address before saving.')
  const normalized = Object.fromEntries(Object.entries(address).map(([key, value]) => [key, value.trim()]))
  localStorage.setItem(storageKey(), JSON.stringify(normalized))
}
