import type { UserProfile } from '../types/profile'

/**
 * Điểm uy tín của tài khoản theo vai trò (BR-REP-01: bắt đầu 100, trần 100, sàn 0), đọc từ profile.reputation.
 * Không dùng profile.rating: đó là điểm đánh giá sao từ giao dịch.
 */
export function reputationScore(profile: UserProfile | null | undefined, role: 'BUYER' | 'SELLER'): number | null {
  const v = profile?.reputation?.[role]
  return v == null ? null : Number(v)
}

/** 100 → "100", 97.5 → "97,5" */
export const formatReputation = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
