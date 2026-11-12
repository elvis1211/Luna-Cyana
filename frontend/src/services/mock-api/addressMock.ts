// MOCK API — Sổ địa chỉ (dùng khi VITE_USE_MOCK_API=true). Mô phỏng đúng quy tắc của backend:
// tối đa 10 địa chỉ, đúng 1 mặc định, xoá mềm và chuyển mặc định sang địa chỉ mới nhất.
import { ApiError } from '../apiError'
import type { AddressPayload, SavedAddress } from '../../types/address'
import { mockDelay } from './mockUtils'

const MAX_ADDRESSES = 10
let nextId = 3
let rows: SavedAddress[] = [
  { address_id: 'ADDR-001', receiver_name: 'Demo Buyer', receiver_phone: '0900000001', province: 'TP. Hồ Chí Minh', district: 'Quận 1', ward: 'Bến Nghé', street_detail: '12 Nguyễn Huệ', address_type: 'Residential', is_default: true, status: 'ACTIVE' },
  { address_id: 'ADDR-002', receiver_name: 'Demo Buyer', receiver_phone: '0900000001', province: 'Hà Nội', district: 'Ba Đình', ward: 'Phúc Xá', street_detail: '5 Hoàng Hoa Thám', address_type: 'Business', is_default: false, status: 'ACTIVE' },
]

const active = () => rows.filter((r) => r.status === 'ACTIVE')
const sorted = () => [...active()].sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.address_id.localeCompare(b.address_id))
function find(id: string): SavedAddress {
  const found = rows.find((r) => r.address_id === id && r.status === 'ACTIVE')
  if (!found) throw new ApiError(404, 'Không tìm thấy địa chỉ')
  return found
}
function apply(target: SavedAddress, p: AddressPayload) {
  Object.assign(target, {
    receiver_name: p.receiver_name.trim(), receiver_phone: p.receiver_phone.trim(), province: p.province.trim(),
    district: p.district.trim(), ward: p.ward.trim(), street_detail: p.street_detail.trim(), address_type: p.address_type?.trim() || null,
  })
}
function clearDefaults(keep?: string) { active().forEach((r) => { if (r.address_id !== keep) r.is_default = false }) }

export async function listAddresses(): Promise<SavedAddress[]> {
  await mockDelay()
  return sorted().map((r) => ({ ...r }))
}

export async function createAddress(payload: AddressPayload): Promise<SavedAddress> {
  await mockDelay()
  if (active().length >= MAX_ADDRESSES) throw new ApiError(409, 'Đã đạt số địa chỉ tối đa')
  const makeDefault = active().length === 0 || payload.is_default === true
  if (makeDefault) clearDefaults()
  const created = { address_id: `ADDR-${String(nextId++).padStart(3, '0')}`, is_default: makeDefault, status: 'ACTIVE' } as SavedAddress
  apply(created, payload)
  rows = [...rows, created]
  return { ...created }
}

export async function updateAddress(id: string, payload: AddressPayload): Promise<SavedAddress> {
  await mockDelay()
  const target = find(id)
  apply(target, payload)
  if (payload.is_default === true && !target.is_default) { clearDefaults(id); target.is_default = true }
  return { ...target }
}

export async function setDefaultAddress(id: string): Promise<void> {
  await mockDelay()
  const target = find(id)
  clearDefaults(id)
  target.is_default = true
}

export async function deleteAddress(id: string): Promise<void> {
  await mockDelay()
  const target = find(id)
  const wasDefault = target.is_default
  target.status = 'INACTIVE'
  target.is_default = false
  if (wasDefault) {
    const latest = [...active()].sort((a, b) => b.address_id.localeCompare(a.address_id))[0]
    if (latest) latest.is_default = true
  }
}
