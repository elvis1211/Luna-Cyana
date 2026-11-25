import { useEffect, useState } from 'react'
import { getMyProfile } from '../services/api/profileApi'
import type { UserProfile } from '../types/profile'

/**
 * Hồ sơ của tài khoản đang đăng nhập, dùng chung giữa navbar/sidebar (BuyerLayout, SellerLayout) và trang hồ sơ:
 * trang hồ sơ lưu tên hoặc đổi ảnh đại diện thì gọi publishProfile, mọi nơi đang hiện hồ sơ cập nhật cùng lúc.
 */
let current: UserProfile | null = null
const listeners = new Set<(p: UserProfile | null) => void>()

export function publishProfile(p: UserProfile | null) {
  current = p
  listeners.forEach((fn) => fn(p))
}

/** Tải lại hồ sơ từ server rồi phát cho mọi nơi đang dùng */
export function reloadProfile(): Promise<UserProfile | null> {
  return getMyProfile().then((p) => { publishProfile(p); return p }, () => current)
}

/** userId: tài khoản đang đăng nhập; bản nhớ tạm của tài khoản khác (vừa đổi tài khoản) bị bỏ qua */
export function useMyProfile(userId: string | number | null | undefined): UserProfile | null {
  const [profile, setProfile] = useState<UserProfile | null>(() =>
    current && userId != null && String(current.user_id) === String(userId) ? current : null)
  useEffect(() => {
    listeners.add(setProfile)
    void reloadProfile()
    return () => { listeners.delete(setProfile) }
  }, [userId])
  return profile && userId != null && String(profile.user_id) === String(userId) ? profile : null
}
