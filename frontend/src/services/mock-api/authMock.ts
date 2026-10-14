// =============================================================================
// MOCK API — Auth (dùng khi VITE_USE_MOCK_API=true), mô phỏng response theo API_LIST
//   Tài khoản demo đã verify: a@gmail.com / Abc@1234
//   OTP luôn là 123456 — resend cách nhau tối thiểu 60s (429 nếu gọi sớm)
// =============================================================================
import type { LoginPayload, RegisterPayload, ResetPasswordPayload, User } from '../../types/auth'
import type { MessageResponse } from '../../types/common'
import { ApiError } from '../apiError'
import { mockDelay } from './mockUtils'

const MOCK_OTP = '123456'
const MOCK_SESSION_KEY = 'nexus_mock_session'

interface MockAccount {
  user: User & { full_name?: string }
  password: string
  verified: boolean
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

export async function register(payload: RegisterPayload): Promise<MessageResponse> {
  await mockDelay()
  if (findAccount(payload.user_mail)) throw new ApiError(409, 'Email already exists')
  if (mockAccounts.some((a) => a.user.user_name === payload.user_name)) {
    throw new ApiError(409, 'Username already exists')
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

export async function verifyOtp(user_mail: string, otp: string): Promise<MessageResponse> {
  await mockDelay()
  const acc = findAccount(user_mail)
  if (!acc) throw new ApiError(404, 'Account not found')
  if (otp !== MOCK_OTP) throw new ApiError(400, 'Invalid or expired OTP')
  acc.verified = true
  return { message: 'Verification successful' }
}

export async function resendOtp(user_mail: string): Promise<MessageResponse> {
  await mockDelay()
  const acc = findAccount(user_mail)
  if (!acc) throw new ApiError(404, 'Account not found')
  const key = acc.user.user_mail.toLowerCase()
  const last = mockOtpSentAt.get(key) ?? 0
  if (Date.now() - last < 60_000) throw new ApiError(429, 'Please wait 60s')
  mockOtpSentAt.set(key, Date.now())
  return { message: 'OTP has been resent' }
}

export async function login(payload: LoginPayload): Promise<{ user: User }> {
  await mockDelay()
  const acc = findAccount(payload.user_mail)
  if (!payload.user_mail || !payload.password) throw new ApiError(400, 'Missing required fields')
  if (!acc || acc.password !== payload.password) throw new ApiError(401, 'Incorrect email or password')
  if (!acc.verified) throw new ApiError(403, 'Account not verified')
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
  if (!acc) throw new ApiError(401, 'Not authenticated')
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
  if (!/^\S+@\S+\.\S+$/.test(String(user_mail))) throw new ApiError(400, 'Invalid email')
  mockResetPending.add(String(user_mail).toLowerCase())
  return { message: 'If the email exists, an OTP has been sent' }
}

export async function resetPassword(payload: ResetPasswordPayload): Promise<MessageResponse> {
  await mockDelay()
  const acc = findAccount(payload.user_mail)
  if (!acc) throw new ApiError(404, 'Account not found')
  if (payload.otp !== MOCK_OTP || !mockResetPending.has(acc.user.user_mail.toLowerCase())) {
    throw new ApiError(400, 'Invalid or expired OTP')
  }
  acc.password = String(payload.new_password)
  mockResetPending.delete(acc.user.user_mail.toLowerCase())
  return { message: 'Password reset successful' }
}
