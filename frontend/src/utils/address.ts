import type { AddressPayload, SavedAddress } from '../types/address'
import type { DeliveryAddress } from '../types/payment'

export const MAX_ADDRESSES = 10
const PHONE = /^[+\d][\d\s().-]{7,19}$/

/** Dữ liệu form thêm/sửa địa chỉ (camelCase, dùng trong React state). */
export interface AddressForm {
  receiverName: string
  receiverPhone: string
  province: string
  district: string
  ward: string
  streetDetail: string
  addressType: string
  isDefault: boolean
}

export const emptyAddressForm: AddressForm = {
  receiverName: '', receiverPhone: '', province: '', district: '', ward: '', streetDetail: '', addressType: 'Residential', isDefault: false,
}

export const savedToForm = (a: SavedAddress): AddressForm => ({
  receiverName: a.receiver_name, receiverPhone: a.receiver_phone, province: a.province, district: a.district,
  ward: a.ward, streetDetail: a.street_detail, addressType: !a.address_type || a.address_type === 'Giao tới kho' ? 'Residential' : a.address_type, isDefault: a.is_default, // "Giao tới kho" đã bỏ: sửa địa chỉ cũ thì về Nhà riêng
})

export const formToPayload = (f: AddressForm): AddressPayload => ({
  receiver_name: f.receiverName.trim(), receiver_phone: f.receiverPhone.trim(), province: f.province.trim(),
  district: f.district.trim(), ward: f.ward.trim(), street_detail: f.streetDetail.trim(),
  address_type: f.addressType.trim() || undefined, is_default: f.isDefault,
})

/** Địa chỉ trong sổ -> địa chỉ giao hàng của checkout (snapshot gửi kèm khi thanh toán). */
export const savedToDelivery = (a: SavedAddress): DeliveryAddress => ({
  name: a.receiver_name, phone: a.receiver_phone, street: a.street_detail, city: a.province, district: a.district, ward: a.ward,
})

/** Địa chỉ nhập tại checkout -> payload lưu vào sổ địa chỉ. */
export const deliveryToPayload = (d: DeliveryAddress, isDefault: boolean): AddressPayload => ({
  receiver_name: d.name.trim(), receiver_phone: d.phone.trim(), province: d.city.trim(),
  district: (d.district ?? '').trim(), ward: (d.ward ?? '').trim(), street_detail: d.street.trim(), is_default: isDefault,
})

export function isValidAddress(value: DeliveryAddress) {
  return !!value.name.trim() && value.name.trim().length <= 150
    && !!value.street.trim() && value.street.trim().length <= 255
    && !!value.city.trim() && value.city.trim().length <= 100
    && PHONE.test(value.phone.trim())
}

/** Sổ địa chỉ yêu cầu đủ tỉnh / quận / phường, chặt hơn checkout. */
export const canSaveToBook = (d: DeliveryAddress) => isValidAddress(d) && !!d.district?.trim() && !!d.ward?.trim()

/** So khớp hai địa chỉ giao hàng theo nội dung (bỏ khác biệt hoa/thường và khoảng trắng thừa). */
export function sameDeliveryAddress(a: DeliveryAddress, b: DeliveryAddress) {
  const norm = (v?: string) => (v ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  return norm(a.name) === norm(b.name) && norm(a.phone) === norm(b.phone) && norm(a.street) === norm(b.street)
    && norm(a.city) === norm(b.city) && norm(a.district) === norm(b.district) && norm(a.ward) === norm(b.ward)
}