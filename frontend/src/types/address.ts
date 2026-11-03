// Sổ địa chỉ buyer — khớp /api/v1/user/addresses
export interface SavedAddress {
  address_id: string
  receiver_name: string
  receiver_phone: string
  province: string
  district: string
  ward: string
  street_detail: string
  address_type: string | null
  is_default: boolean
  status: string
}

export interface AddressPayload {
  receiver_name: string
  receiver_phone: string
  province: string
  district: string
  ward: string
  street_detail: string
  address_type?: string
  is_default?: boolean
}
