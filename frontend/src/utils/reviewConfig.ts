// Tham số hiển thị của khu kiểm duyệt (Đặc tả bàn giao Dev §7). Backend vẫn là nơi áp dụng thật.

/** task.lease_h = 2 (BR-TASK-02) */
export const REVIEW_LEASE_MS = 2 * 3_600_000
/** Hồ sơ còn ≤ 4 giờ tới hạn kiểm duyệt (hoặc đã quá hạn) được tính là "sắp quá hạn SLA" — SLA chưa chốt (OPEN-07) */
export const REVIEW_SLA_WARNING_MS = 4 * 3_600_000

/** Mốc 00:00 hôm nay theo giờ Việt Nam (ISO) */
export function startOfTodayVn(now = Date.now()): string {
  const offset = 7 * 3_600_000
  const vnMidnight = Math.floor((now + offset) / 86_400_000) * 86_400_000 - offset
  return new Date(vnMidnight).toISOString()
}
