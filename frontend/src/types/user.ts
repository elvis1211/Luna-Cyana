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
  staff_groups: StaffGroupCode[] // bắt buộc ít nhất 1 nhóm, mã theo identity.staff_group
}

// 5 nhóm Staff seed trong Flyway V23 (identity.staff_group.group_code)
export type StaffGroupCode = 'SUPPORT' | 'REVIEW' | 'AUCTION' | 'OPERATIONS' | 'FINANCE'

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
  staff_groups: StaffGroupCode[]
}

export interface CreateStaffResponse {
  success: boolean
  data: CreatedStaff
}
