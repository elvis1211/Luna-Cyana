import type { UpdateProfilePayload, UserProfile } from '../../types/profile'
import { request } from './httpClient'

export const getMyProfile = () => request<UserProfile>('GET', '/profile/me')

export const updateMyProfile = (payload: UpdateProfilePayload) =>
  request<UserProfile>('PUT', '/profile/me', payload)
