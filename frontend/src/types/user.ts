import type { Gender } from './auth'

// Body của POST /user/create — role luôn là STAFF do server quyết định, không gửi lên
export interface CreateStaffPayload {
  full_name?: string
  user_name: string
  user_mail: string
  password: string
  confirm_password: string
  phone_number: string
  gender: Gender
  date_of_birth: string // yyyy-mm-dd
}

export interface CreatedStaff {
  userId: number
  userName: string
  userMail: string
  phoneNumber: string
  gender: Gender
  address: string | null
  dateOfBirth: string
  rating: number
  roles: string[]
}

export interface CreateStaffResponse {
  success: boolean
  data: CreatedStaff
}
