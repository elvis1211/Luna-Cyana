// MOCK API — User (dùng khi VITE_USE_MOCK_API=true), mô phỏng POST /user/create
import type { CreateStaffPayload, CreateStaffResponse } from '../../types/user'
import { addMockStaffAccount } from './authMock'
import { mockDelay } from './mockUtils'

export async function createStaff(payload: CreateStaffPayload): Promise<CreateStaffResponse> {
  await mockDelay()
  const userId = addMockStaffAccount(payload)
  return {
    success: true,
    data: {
      userId,
      userName: payload.user_name,
      userMail: payload.user_mail.toLowerCase(),
      phoneNumber: payload.phone_number,
      gender: payload.gender,
      address: null,
      dateOfBirth: payload.date_of_birth,
      rating: 0,
      roles: ['STAFF'],
    },
  }
}
