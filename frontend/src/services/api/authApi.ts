// Gọi API thật — Endpoint: /api/v1/auth
import type { LoginPayload, RegisterPayload, ResetPasswordPayload, User } from '../../types/auth'
import type { MessageResponse } from '../../types/common'
import { request } from './httpClient'

export const register = (payload: RegisterPayload) =>
  request<MessageResponse>('POST', '/auth/register', payload)

export const verifyOtp = (user_mail: string, otp: string) =>
  request<MessageResponse>('POST', '/auth/verify-otp', { user_mail, otp, purpose: 'REGISTER' })

export const resendOtp = (user_mail: string) =>
  request<MessageResponse>('POST', '/auth/resend-otp', { user_mail, purpose: 'REGISTER' })

export const login = (payload: LoginPayload) =>
  request<{ user: User }>('POST', '/auth/login', payload)

export const me = () => request<User>('GET', '/auth/me')

export const refresh = () => request<null>('POST', '/auth/refresh')

export const logout = () => request<MessageResponse>('POST', '/auth/logout')

export const forgotPassword = (user_mail: string) =>
  request<MessageResponse>('POST', '/auth/forgot-password', { user_mail })

export const resetPassword = (payload: ResetPasswordPayload) =>
  request<MessageResponse>('POST', '/auth/reset-password', payload)
