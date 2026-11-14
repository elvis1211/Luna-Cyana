// Kiểm tra biểu phí ký gửi: dải giá liên tục, không chồng chéo, tỉ lệ hợp lệ. Dùng chung cho form và mock.
import type { FeeTier, FeeTierInput } from '../types/feeSchedule'

export const MAX_RATE = 100

/** Lỗi theo từng trường của một bậc so với các bậc còn lại */
export function validateTier(input: FeeTierInput, others: FeeTier[], today: string): Partial<Record<keyof FeeTierInput, string>> {
  const e: Partial<Record<keyof FeeTierInput, string>> = {}
  if (!input.name.trim()) e.name = 'Nhập tên bậc phí.'
  if (!(input.min_value >= 0)) e.min_value = 'Nhập giá trị từ.'
  if (input.max_value !== null && input.max_value <= input.min_value) e.max_value = 'Giá trị đến phải lớn hơn giá trị từ.'
  for (const key of ['online_rate', 'premium_rate', 'vat_rate'] as const) {
    const v = input[key]
    if (!Number.isFinite(v) || v < 0 || v > MAX_RATE) e[key] = `Nhập tỉ lệ từ 0 đến ${MAX_RATE}%.`
  }
  if (!input.effective_from) e.effective_from = 'Chọn ngày hiệu lực.'
  else if (input.effective_from < today) e.effective_from = 'Ngày hiệu lực không được ở quá khứ.'
  if (!e.min_value && !e.max_value) {
    const hi = input.max_value ?? Infinity
    const clash = others.find((t) => input.min_value <= (t.max_value ?? Infinity) && t.min_value <= hi)
    if (clash) e.min_value = `Dải giá chồng lên "${clash.name}".`
  }
  return e
}

/** Khoảng hở giữa các bậc (đã sắp theo min_value); rỗng = liên tục */
export function findGaps(tiers: FeeTier[]): { after: string; from: number; to: number }[] {
  const sorted = [...tiers].sort((a, b) => a.min_value - b.min_value)
  const gaps: { after: string; from: number; to: number }[] = []
  for (let i = 1; i < sorted.length; i++) {
    const prevMax = sorted[i - 1].max_value
    if (prevMax === null) continue
    if (sorted[i].min_value > prevMax + 1) gaps.push({ after: sorted[i - 1].name, from: prevMax + 1, to: sorted[i].min_value - 1 })
  }
  return gaps
}

export const sortTiers = (tiers: FeeTier[]) => [...tiers].sort((a, b) => a.min_value - b.min_value)
