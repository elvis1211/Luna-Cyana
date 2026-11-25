import type { UpdateProfilePayload, UserProfile } from '../../types/profile'
import { request } from './httpClient'

export const getMyProfile = () => request<UserProfile>('GET', '/profile/me')

export const updateMyProfile = (payload: UpdateProfilePayload) =>
  request<UserProfile>('PUT', '/profile/me', payload)

/** POST /profile/me/avatar — ảnh JPG/PNG/WebP tối đa 2 MB, trả hồ sơ mới */
export const uploadAvatar = (file: File) => {
  const form = new FormData()
  form.append('file', file)
  return request<UserProfile>('POST', '/profile/me/avatar', form)
}

/** DELETE /profile/me/avatar — gỡ ảnh, về ảnh chữ cái tên */
export const removeAvatar = () => request<UserProfile>('DELETE', '/profile/me/avatar')
