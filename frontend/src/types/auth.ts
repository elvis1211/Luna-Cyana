export type Gender = 'MALE' | 'FEMALE' | 'OTHER'

export interface User {
  user_id: number | string
  user_name: string
  user_mail: string
  roles: string[]
  permissions?: string[]
  /** Nhóm được backend trả về từ /auth/me; không suy nhóm từ permission. */
  staff_groups?: import('./user').StaffGroupCode[]
  /** Họ tên hiển thị (tuỳ chọn; thiếu thì dùng user_name) */
  full_name?: string
}

export interface RegisterPayload {
  full_name?: string
  user_name: string
  user_mail: string
  password: string
  confirm_password: string
  phone_number: string
  gender: Gender
  date_of_birth: string // yyyy-mm-dd
  role?: 'BUYER' | 'SELLER'
}

export interface LoginPayload {
  user_mail: string
  password: string
}

export interface ResetPasswordPayload {
  user_mail: string
  otp: string
  new_password: string
  confirm_password: string
}
