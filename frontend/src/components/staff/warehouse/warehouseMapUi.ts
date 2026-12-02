import type { WarehouseMap, WarehouseMapItem, WarehouseSlot } from '../../../types/warehouse'

// Dùng chung cho sơ đồ kho 2D / 3D: quy tắc "đồ nặng để dưới, đồ nhẹ để trên"

/** Màu khối hàng theo tầng phù hợp với cân nặng: tầng 1 (nặng nhất) đậm nhất, càng lên cao càng sáng */
const LEVEL_TONES = [
  'var(--color-luna-teal)',
  'var(--color-luna-primary-hover)',
  'var(--color-luna-primary)',
  'var(--color-luna-primary-soft)',
]

export const OVERWEIGHT_TONE = 'var(--color-luna-danger)'
/** Hàng quá tải nằm ở khu sàn: đậm hơn cả tầng 1 */
export const FLOOR_TONE = 'color-mix(in oklab, var(--color-luna-teal), var(--color-luna-scrim) 40%)'

/** Sức chịu tải lớn nhất của kệ (tầng 1): nặng hơn là hàng quá tải, phải để khu sàn */
export const shelfMax = (levels: WarehouseMap['levels']) => Math.max(...levels.map((l) => l.max_weight_kg))

/** Nên xếp kiện ở đâu, theo cân nặng: tầng kệ, khu sàn, hay quá khổ cả khu sàn */
export function placeHint(map: WarehouseMap, weight: number | null | undefined) {
  if (weight != null && weight > map.floor.max_weight_kg) return `quá khổ, nặng hơn ô pallet (${kg(map.floor.max_weight_kg)})`
  if (weight != null && weight > shelfMax(map.levels)) return 'nên để khu sàn / pallet'
  return `nên để tầng ${idealLevel(map.levels, weight)}`
}

export const kg = (n: number | null | undefined) =>
  n == null ? 'chưa cân' : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(n)} kg`

export const slotLabel = (s: Pick<WarehouseSlot, 'kind' | 'zone' | 'rack' | 'level' | 'position'>) =>
  s.kind === 'FLOOR'
    ? `Khu sàn · Pallet ${String(s.position).padStart(2, '0')}`
    : `Dãy ${s.zone} · Kệ ${String(s.rack).padStart(2, '0')} · Tầng ${s.level} · Ô ${s.position}`

/**
 * Tầng cao nhất còn chịu được cân nặng này: chỗ nên xếp kiện (đồ nhẹ lên cao, chừa tầng thấp cho đồ nặng).
 * Không biết cân nặng thì coi như cần tầng 1.
 */
export function idealLevel(levels: WarehouseMap['levels'], weight: number | null | undefined) {
  if (weight == null) return 1
  let best = 1
  for (const l of levels) if (l.max_weight_kg >= weight && l.level > best) best = l.level
  return best
}

export function itemTone(levels: WarehouseMap['levels'], item: WarehouseMapItem) {
  if (item.overweight) return OVERWEIGHT_TONE
  if (item.weight_kg != null && item.weight_kg > shelfMax(levels)) return FLOOR_TONE
  const level = idealLevel(levels, item.weight_kg)
  return LEVEL_TONES[Math.min(level, LEVEL_TONES.length) - 1]
}

/** Màu chữ đặt trên khối hàng: nền đậm (tầng 1, khu sàn) dùng chữ sáng, nền sáng dùng chữ tối */
export function itemInk(levels: WarehouseMap['levels'], item: WarehouseMapItem) {
  const tone = itemTone(levels, item)
  return tone === FLOOR_TONE || tone === LEVEL_TONES[0] ? 'text-luna-text' : 'text-luna-on-primary'
}

/** Ô nhận được kiện đang chọn: chính ô của kiện, hoặc còn chỗ (số kiện) và còn đủ tải cho cân nặng của kiện */
export function canHold(slot: WarehouseSlot, item: WarehouseMapItem) {
  if (slot.items.some((it) => it.inbound_id === item.inbound_id)) return true
  return slot.items.length < slot.max_items && slot.load_kg + (item.weight_kg ?? 0) <= slot.max_weight_kg
}

/** Tỉ lệ tải của ô (0–1+) để vẽ thanh tải */
export const loadRatio = (slot: WarehouseSlot) => (slot.max_weight_kg > 0 ? slot.load_kg / slot.max_weight_kg : 0)

/** Dải cân nặng của mỗi tầng, cho chú giải: tầng 4 "≤ 3 kg", tầng 3 "3 – 8 kg"…, tầng 1 "8 – 50 kg" */
export function levelBands(levels: WarehouseMap['levels']) {
  const sorted = [...levels].sort((a, b) => b.level - a.level)
  return sorted.map((l, i) => {
    const lower = sorted[i - 1]?.max_weight_kg
    const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
    return {
      level: l.level,
      max: l.max_weight_kg,
      band: lower == null ? `≤ ${nf.format(l.max_weight_kg)} kg` : `${nf.format(lower)} – ${nf.format(l.max_weight_kg)} kg`,
      tone: LEVEL_TONES[Math.min(l.level, LEVEL_TONES.length) - 1],
    }
  })
}

/** Trạng thái hiển thị của một ô khi đang chọn kiện để xếp */
export type PickState = 'target' | 'blocked' | null

export function pickState(slot: WarehouseSlot, picking: WarehouseMapItem | null): PickState {
  if (!picking) return null
  return canHold(slot, picking) ? 'target' : 'blocked'
}
