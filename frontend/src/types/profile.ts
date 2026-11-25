export interface ProfileAddress {
  address_id: number | null
  receiver_name: string | null
  receiver_phone: string | null
  province: string | null
  district: string | null
  ward: string | null
  street_detail: string | null
  address_type: string | null
  is_default: boolean | null
}

export interface UserProfile {
  user_id: number
  user_name: string
  full_name: string | null
  user_mail: string
  email_verified: boolean
  phone_number: string | null
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null
  date_of_birth: string | null
  avatar_url: string | null
  roles: string[]
  /** Điểm đánh giá sao (0-5) từ giao dịch, không phải điểm uy tín */
  rating: number | null
  review_count: number
  address: ProfileAddress | null
  /** Điểm uy tín theo vai trò tài khoản có, vd. { BUYER: 100 } (BR-REP-01) */
  reputation?: Partial<Record<'BUYER' | 'SELLER', number>>
}

export interface UpdateProfilePayload {
  full_name: string
  phone_number: string
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null
  date_of_birth: string | null
}
