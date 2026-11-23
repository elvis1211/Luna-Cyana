// Kiểm tra biểu phí ký gửi v0.8: các bậc [min, max) liền nhau từ 0, không chồng, không hở; phí cố định không âm.
import type { FeeTier, FeeTierInput } from '../types/feeSchedule'

/** Lỗi theo từng trường của một bậc so với các bậc còn lại */
export function validateTier(input: FeeTierInput, others: FeeTier[]): Partial<Record<keyof FeeTierInput, string>> {
  const e: Partial<Record<keyof FeeTierInput, string>> = {}
  if (!input.name.trim()) e.name = 'Nhập tên bậc phí.'
  if (!(input.min_value >= 0)) e.min_value = 'Nhập giá trị từ.'
  if (input.max_value !== null && input.max_value <= input.min_value) e.max_value = 'Giá trị đến phải lớn hơn giá trị từ.'
  if (!(input.online_fee >= 0)) e.online_fee = 'Nhập phí Online (đ).'
  if (!(input.premium_fee >= 0)) e.premium_fee = 'Nhập phí Premium (đ).'
  if (!e.min_value && !e.max_value) {
    const hi = input.max_value ?? Infinity
    const clash = others.find((t) => input.min_value < (t.max_value ?? Infinity) && t.min_value < hi)
    if (clash) e.min_value = `Dải giá chồng lên "${clash.name}".`
  }
  return e
}

/** Vấn đề làm bản nháp chưa áp dụng được (khớp kiểm tra của backend) */
export function coverageIssues(tiers: FeeTier[]): string[] {
  const sorted = sortTiers(tiers)
  if (sorted.length === 0) return ['Cần ít nhất một bậc.']
  const issues: string[] = []
  if (sorted[0].min_value !== 0) issues.push('Bậc đầu tiên phải bắt đầu từ 0 đ.')
  sorted.forEach((t, i) => {
    const last = i === sorted.length - 1
    if (last && t.max_value !== null) issues.push(`Bậc cuối "${t.name}" phải để trống giá trị đến (trở lên).`)
    if (!last) {
      if (t.max_value === null) issues.push(`Chỉ bậc cuối được để trống giá trị đến ("${t.name}").`)
      else if (t.max_value !== sorted[i + 1].min_value) issues.push(`"${t.name}" kết thúc ở ${t.max_value.toLocaleString('vi-VN')} đ nhưng bậc sau bắt đầu ở ${sorted[i + 1].min_value.toLocaleString('vi-VN')} đ.`)
    }
  })
  return issues
}

export const sortTiers = (tiers: FeeTier[]) => [...tiers].sort((a, b) => a.min_value - b.min_value)
