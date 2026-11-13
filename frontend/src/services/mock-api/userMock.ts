// MOCK API — User (dùng khi VITE_USE_MOCK_API=true), mô phỏng POST /user/create
import type { CreateStaffPayload, CreateStaffResponse } from '../../types/user'
import { addMockStaffAccount } from './authMock'
import { mockDelay } from './mockUtils'
import { ApiError } from '../apiError'
import { STAFF_GROUP_OPTIONS } from '../../utils/constants'

export async function createStaff(payload: CreateStaffPayload): Promise<CreateStaffResponse> {
  await mockDelay()
  // Giống StaffGroupService.validateGroupCodes: rỗng hoặc sai mã => 400
  if (!payload.staff_groups?.length || payload.staff_groups.some((g) => !STAFF_GROUP_OPTIONS.some((o) => o.code === g))) {
    throw new ApiError(400, 'Invalid staff group')
  }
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
      staff_groups: [...new Set(payload.staff_groups)].sort(),
    },
  }
}
