// =============================================================================
// MOCK API — Auth (dùng khi VITE_USE_MOCK_API=true), mô phỏng response theo API_LIST
//   Tài khoản demo đã verify (mật khẩu Abc@1234): a@gmail.com, seller@gmail.com, staff@gmail.com, ops@gmail.com, auction@gmail.com, finance@gmail.com, support@gmail.com, admin@gmail.com
//   OTP luôn là 123456 — resend cách nhau tối thiểu 60s (429 nếu gọi sớm)
// =============================================================================
import type { LoginPayload, RegisterPayload, ResetPasswordPayload, User } from '../../types/auth'
import type { MessageResponse } from '../../types/common'
import type { CreateStaffPayload } from '../../types/user'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'

const MOCK_OTP = '123456'
const MOCK_SESSION_KEY = 'nexus_mock_session'

interface MockAccount {
  user: User & { full_name?: string }
  password: string
  verified: boolean
  phone_number?: string
}

const mockAccounts: MockAccount[] = [
  {
    user: {
      user_id: 1,
      user_name: 'gnouhk',
      user_mail: 'a@gmail.com',
      full_name: 'Demo Buyer',
      roles: ['BUYER'],
      permissions: ['BID_CREATE'],
    },
    password: 'Abc@1234',
    verified: true,
  },
  {
    user: {
      user_id: 2,
      user_name: 'seller_demo',
      user_mail: 'seller@gmail.com',
      full_name: 'Demo Seller',
      roles: ['SELLER'],
      permissions: ['PRODUCT_CREATE', 'AUCTION_CREATE'],
    },
    password: 'Abc@1234',
    verified: true,
  },
  {
    user: {
      user_id: 3,
      user_name: 'staff_demo',
      user_mail: 'staff@gmail.com',
      staff_groups: ['REVIEW'],
      full_name: 'Trần Nhật Minh',
      roles: ['STAFF'],
      // Nhóm REVIEW theo V23__staff_groups_permissions.sql
      permissions: ['TASK.VIEW', 'TASK.CLAIM', 'PRODUCT.REVIEW', 'PRODUCT.APPROVE', 'PRODUCT.REJECT'],
    },
    password: 'Abc@1234',
    verified: true,
  },
  {
    user: {
      user_id: 5,
      user_name: 'ops_demo',
      user_mail: 'ops@gmail.com',
      staff_groups: ['OPERATIONS'],
      full_name: 'Hoàng Nam',
      roles: ['STAFF'],
      // Nhóm OPERATIONS theo V23__staff_groups_permissions.sql
      permissions: ['TASK.VIEW', 'TASK.CLAIM', 'INBOUND.VIEW', 'INBOUND.RECEIVE', 'OUTBOUND.VIEW', 'OUTBOUND.DISPATCH'],
    },
    password: 'Abc@1234',
    verified: true,
  },
  {
    user: {
      user_id: 6,
      user_name: 'auction_demo',
      user_mail: 'auction@gmail.com',
      staff_groups: ['AUCTION'],
      full_name: 'Lê Hoàng Sơn',
      roles: ['STAFF'],
      // Nhóm AUCTION theo V23__staff_groups_permissions.sql
      permissions: [
        'TASK.VIEW', 'TASK.CLAIM', 'CONSIGNMENT.VIEW', 'CONSIGNMENT.PROPOSE', 'AUCTION.SETUP', 'AUCTION.SCHEDULE',
        'AUCTION.CANCEL', 'AUCTION.VIEW', 'AUCTION.REVIEW', 'AUCTION.APPROVE', 'AUCTION.REJECT',
      ],
    },
    password: 'Abc@1234',
    verified: true,
  },
  {
    user: {
      user_id: 7,
      user_name: 'finance_demo',
      user_mail: 'finance@gmail.com',
      staff_groups: ['FINANCE'],
      full_name: 'Mai Linh',
      roles: ['STAFF'],
      // Nhóm FINANCE theo V23__staff_groups_permissions.sql
      permissions: ['TASK.VIEW', 'TASK.CLAIM', 'PAYOUT.VIEW', 'PAYOUT.APPROVE', 'REPORT.REVENUE.VIEW'],
    },
    password: 'Abc@1234',
    verified: true,
  },
  {
    user: {
      user_id: 8,
      user_name: 'support_demo',
      user_mail: 'support@gmail.com',
      staff_groups: ['SUPPORT'],
      full_name: 'Minh Trang',
      roles: ['STAFF'],
      // Nhóm SUPPORT theo V23__staff_groups_permissions.sql (+ COMPLAINT.* đề xuất cho xử lý khiếu nại)
      permissions: [
        'TASK.VIEW', 'TASK.CLAIM', 'USER.VIEW', 'ORDER.VIEW', 'AUCTION.VIEW', 'SHIPPING.VIEW_SHIPMENT',
        'REPUTATION.VIEW', 'REPUTATION.PENALTY.VIEW', 'COMPLAINT.VIEW', 'COMPLAINT.RESOLVE',
      ],
    },
    password: 'Abc@1234',
    verified: true,
  },
  {
    user: {
      user_id: 4,
      user_name: 'admin_demo',
      user_mail: 'admin@gmail.com',
      full_name: 'Demo Admin',
      roles: ['ADMIN'],
      permissions: ['USER.CREATE', 'TASK.VIEW', 'TASK.REASSIGN', 'STAFF_GROUP.MANAGE', 'AUDIT_LOG.VIEW'],
    },
    password: 'Abc@1234',
    verified: true,
  },
]

const mockOtpSentAt = new Map<string, number>()
const mockResetPending = new Set<string>()

const findAccount = (mail: unknown) =>
  mockAccounts.find((a) => a.user.user_mail.toLowerCase() === String(mail).toLowerCase())

function mockSession(): string | null {
  try {
    return sessionStorage.getItem(MOCK_SESSION_KEY)
  } catch {
    return null
  }
}

/** Người dùng đang đăng nhập ở chế độ mock (dùng cho các mock cần biết "tôi" là ai). */
export function getMockSessionUser(): { user_id: number | string; user_name: string; full_name?: string } | null {
  return findAccount(mockSession())?.user ?? null
}

export async function register(payload: RegisterPayload): Promise<MessageResponse> {
  await mockDelay()
  if (findAccount(payload.user_mail)) throw new ApiError(409, 'Email đã tồn tại')
  if (mockAccounts.some((a) => a.user.user_name === payload.user_name)) {
    throw new ApiError(409, 'Tên đăng nhập đã tồn tại')
  }
  const role = payload.role === 'SELLER' ? 'SELLER' : 'BUYER'
  const permissions = role === 'SELLER'
    ? ['PRODUCT_CREATE', 'AUCTION_CREATE']
    : ['BID_CREATE']
  mockAccounts.push({
    user: {
      user_id: mockAccounts.length + 1,
      user_name: String(payload.user_name),
      user_mail: String(payload.user_mail),
      full_name: payload.full_name ? String(payload.full_name) : undefined,
      roles: [role],
      permissions,
    },
    password: String(payload.password),
    verified: false,
  })
  mockOtpSentAt.set(String(payload.user_mail).toLowerCase(), Date.now())
  return { message: 'Registration successful. Please verify your OTP' }
}

/** Dùng cho userMock: Admin tạo Staff, đăng nhập được ngay. Tài khoản chỉ tồn tại tới khi tải lại trang. */
export function addMockStaffAccount(payload: CreateStaffPayload): number {
  const session = findAccount(mockSession())
  if (!session) throw new ApiError(401, 'Bạn chưa đăng nhập')
  if (!session.user.roles.includes('ADMIN')) throw new ApiError(403, 'Bạn không có quyền thực hiện thao tác này')

  const mail = payload.user_mail.toLowerCase()
  // 0901234567 và +84901234567 là cùng một số
  const phone = (value?: string) => value?.replace(/^\+84/, '0')
  if (findAccount(mail)) throw new ApiError(409, 'Email đã tồn tại')
  if (mockAccounts.some((a) => a.user.user_name.toLowerCase() === payload.user_name.toLowerCase())) {
    throw new ApiError(409, 'Tên đăng nhập đã tồn tại')
  }
  if (mockAccounts.some((a) => phone(a.phone_number) === phone(payload.phone_number))) {
    throw new ApiError(409, 'Số điện thoại đã tồn tại')
  }

  const user_id = mockAccounts.length + 1
  mockAccounts.push({
    user: {
      user_id,
      user_name: payload.user_name,
      user_mail: mail,
      full_name: payload.full_name,
      roles: ['STAFF'],
      staff_groups: [...payload.staff_groups],
      permissions: ['AUCTION.LIST', 'AUCTION.APPROVE'],
    },
    password: payload.password,
    verified: true,
    phone_number: payload.phone_number,
  })
  return user_id
}

export async function verifyOtp(user_mail: string, otp: string): Promise<MessageResponse> {
  await mockDelay()
  const acc = findAccount(user_mail)
  if (!acc) throw new ApiError(404, 'Không tìm thấy tài khoản')
  if (otp !== MOCK_OTP) throw new ApiError(400, 'Mã OTP sai hoặc đã hết hạn')
  acc.verified = true
  return { message: 'Verification successful' }
}

export async function resendOtp(user_mail: string): Promise<MessageResponse> {
  await mockDelay()
  const acc = findAccount(user_mail)
  if (!acc) throw new ApiError(404, 'Không tìm thấy tài khoản')
  const key = acc.user.user_mail.toLowerCase()
  const last = mockOtpSentAt.get(key) ?? 0
  if (Date.now() - last < 60_000) throw new ApiError(429, 'Vui lòng đợi 60 giây')
  mockOtpSentAt.set(key, Date.now())
  return { message: 'OTP has been resent' }
}

export async function login(payload: LoginPayload): Promise<{ user: User }> {
  await mockDelay()
  const acc = findAccount(payload.user_mail)
  if (!payload.user_mail || !payload.password) throw new ApiError(400, 'Thiếu thông tin bắt buộc')
  if (!acc || acc.password !== payload.password) throw new ApiError(401, 'Email hoặc mật khẩu không đúng')
  if (!acc.verified) throw new ApiError(403, 'Tài khoản chưa xác minh email')
  sessionStorage.setItem(MOCK_SESSION_KEY, acc.user.user_mail)
  return {
    user: {
      user_id: acc.user.user_id,
      user_name: acc.user.user_name,
      user_mail: acc.user.user_mail,
      roles: acc.user.roles,
    },
  }
}

export async function me(): Promise<User> {
  await mockDelay()
  const acc = findAccount(mockSession())
  if (!acc) throw new ApiError(401, 'Bạn chưa đăng nhập')
  return acc.user
}

export async function refresh(): Promise<null> {
  await mockDelay()
  return null
}

export async function logout(): Promise<MessageResponse> {
  await mockDelay()
  sessionStorage.removeItem(MOCK_SESSION_KEY)
  return { message: 'Logout successful' }
}

export async function forgotPassword(user_mail: string): Promise<MessageResponse> {
  await mockDelay()
  if (!/^\S+@\S+\.\S+$/.test(String(user_mail))) throw new ApiError(400, 'Email không hợp lệ')
  mockResetPending.add(String(user_mail).toLowerCase())
  return { message: 'If the email exists, an OTP has been sent' }
}

export async function resetPassword(payload: ResetPasswordPayload): Promise<MessageResponse> {
  await mockDelay()
  const acc = findAccount(payload.user_mail)
  if (!acc) throw new ApiError(404, 'Không tìm thấy tài khoản')
  if (payload.otp !== MOCK_OTP || !mockResetPending.has(acc.user.user_mail.toLowerCase())) {
    throw new ApiError(400, 'Mã OTP sai hoặc đã hết hạn')
  }
  acc.password = String(payload.new_password)
  mockResetPending.delete(acc.user.user_mail.toLowerCase())
  return { message: 'Password reset successful' }
}
