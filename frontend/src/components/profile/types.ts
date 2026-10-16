export type ProfileTab = 'personal' | 'address' | 'security' | 'notifications'

export interface BuyerProfileState {
  fullName: string
  dateOfBirth: string
  gender: 'MALE' | 'FEMALE' | 'OTHER'
  phonePrefix: string
  phoneNumber: string
  email: string
  address: string
  memberId: string
  role: string
  lastSaved: string
  avatarUrl: string | null
}

export interface ToastInfo {
  text: string
  type: 'success' | 'info' | 'error'
}
