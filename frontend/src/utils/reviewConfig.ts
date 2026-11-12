// Tham số hiển thị của khu kiểm duyệt (Đặc tả bàn giao Dev §7). Backend vẫn là nơi áp dụng thật.

/** task.max_in_progress = 1 [ĐỀ XUẤT, BR-TASK-03] */
export const REVIEW_MAX_IN_PROGRESS = 1
/** task.lease_h = 2 (BR-TASK-02) */
export const REVIEW_LEASE_MS = 2 * 3_600_000
/** Chỉ tiêu hồ sơ mỗi ca trực — CHƯA có trong đặc tả, chỉ dùng để hiển thị trên Dashboard cá nhân */
export const REVIEW_DAILY_TARGET = 15
/** Hồ sơ còn ≤ 4 giờ tới hạn kiểm duyệt (hoặc đã quá hạn) được tính là "sắp quá hạn SLA" — SLA chưa chốt (OPEN-07) */
export const REVIEW_SLA_WARNING_MS = 4 * 3_600_000

/** Mốc 00:00 hôm nay theo giờ Việt Nam (ISO) */
export function startOfTodayVn(now = Date.now()): string {
  const offset = 7 * 3_600_000
  const vnMidnight = Math.floor((now + offset) / 86_400_000) * 86_400_000 - offset
  return new Date(vnMidnight).toISOString()
}
