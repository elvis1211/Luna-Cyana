// Mock API — Biểu phí dịch vụ ký gửi: bản nháp v1.2 (2 bậc, chưa chốt), v1.1 bị từ chối, chưa có bản đang áp dụng.
import { ApiError } from '../apiError'
import type { FeeSchedule, FeeScheduleOverview, FeeTierInput } from '../../types/feeSchedule'
import { findGaps, sortTiers, validateTier } from '../../utils/feeTiers'
import { mockDelay } from './mockUtils'

const ME = 'Demo Admin'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

let seq = 2
let draft: FeeSchedule | null = {
  version: '1.2',
  status: 'DRAFT',
  tiers: [
    { tier_id: 'T-1', name: 'Tier 1', min_value: 10_000_000, max_value: 50_000_000, online_rate: 5, premium_rate: 8, vat_rate: 10, effective_from: inDays(30), note: 'Dải giá thông dụng' },
    { tier_id: 'T-2', name: 'Tier 2', min_value: 50_000_001, max_value: 200_000_000, online_rate: 4, premium_rate: 6.5, vat_rate: 10, effective_from: inDays(30), note: 'Giá trị trung cấp cao' },
  ],
  created_by: ME,
  updated_at: new Date(Date.now() - 40 * 60_000).toISOString(),
  note: null,
  decided_by: null,
  decision_note: null,
  decided_at: null,
}

const history: FeeSchedule[] = [
  {
    version: '1.1',
    status: 'REJECTED',
    tiers: [
      { tier_id: 'H-1', name: 'Tier 1', min_value: 10_000_000, max_value: 50_000_000, online_rate: 5, premium_rate: 7, vat_rate: 10, effective_from: '2026-05-01', note: null },
      { tier_id: 'H-2', name: 'Tier 2', min_value: 50_000_001, max_value: 200_000_000, online_rate: 3.5, premium_rate: 5, vat_rate: 10, effective_from: '2026-05-01', note: null },
    ],
    created_by: ME,
    updated_at: ago(209),
    note: 'Đề xuất biểu phí quý 2/2026',
    decided_by: 'Ban Tài chính & Kiểm soát rủi ro',
    decision_note: 'Dải phí Tier 2 chưa tương thích chi phí bảo hiểm vận chuyển két sắt.',
    decided_at: ago(209),
  },
]

const overview = (): FeeScheduleOverview => structuredClone({ draft, active: null, history })

function editable(): FeeSchedule {
  if (!draft) {
    draft = { version: `1.${history.length + 1}`, status: 'DRAFT', tiers: [], created_by: ME, updated_at: new Date().toISOString(), note: null, decided_by: null, decision_note: null, decided_at: null }
  }
  if (draft.status !== 'DRAFT') throw new ApiError(409, 'Bản nháp đang chờ duyệt, rút yêu cầu trước khi sửa')
  return draft
}

function check(input: FeeTierInput, exceptId?: string) {
  const d = editable()
  const errors = validateTier(input, d.tiers.filter((t) => t.tier_id !== exceptId), today())
  const first = Object.values(errors)[0]
  if (first) throw new ApiError(400, first)
  return d
}

export async function getConsignmentFeeSchedule(): Promise<FeeScheduleOverview> {
  await mockDelay()
  return overview()
}

export async function addFeeTier(input: FeeTierInput): Promise<FeeScheduleOverview> {
  await mockDelay()
  const d = check(input)
  seq += 1
  d.tiers = sortTiers([...d.tiers, { ...input, name: input.name.trim(), tier_id: `T-${seq}` }])
  d.updated_at = new Date().toISOString()
  return overview()
}

export async function updateFeeTier(tierId: string, input: FeeTierInput): Promise<FeeScheduleOverview> {
  await mockDelay()
  const d = check(input, tierId)
  if (!d.tiers.some((t) => t.tier_id === tierId)) throw new ApiError(404, 'Không tìm thấy bậc phí')
  d.tiers = sortTiers(d.tiers.map((t) => (t.tier_id === tierId ? { ...input, name: input.name.trim(), tier_id: tierId } : t)))
  d.updated_at = new Date().toISOString()
  return overview()
}

export async function deleteFeeTier(tierId: string): Promise<FeeScheduleOverview> {
  await mockDelay()
  const d = editable()
  d.tiers = d.tiers.filter((t) => t.tier_id !== tierId)
  d.updated_at = new Date().toISOString()
  return overview()
}

export async function submitFeeSchedule(note: string): Promise<FeeScheduleOverview> {
  await mockDelay()
  const d = editable()
  if (d.tiers.length === 0) throw new ApiError(400, 'Cần ít nhất một bậc phí')
  if (findGaps(d.tiers).length) throw new ApiError(400, 'Dải giá giữa các bậc còn khoảng hở')
  if (!note.trim()) throw new ApiError(400, 'Nhập ghi chú cho người duyệt')
  Object.assign(d, { status: 'PENDING_APPROVAL', note: note.trim(), updated_at: new Date().toISOString() })
  return overview()
}

export async function withdrawFeeSchedule(): Promise<FeeScheduleOverview> {
  await mockDelay()
  if (!draft || draft.status !== 'PENDING_APPROVAL') throw new ApiError(409, 'Không có yêu cầu duyệt để rút')
  Object.assign(draft, { status: 'DRAFT', updated_at: new Date().toISOString() })
  return overview()
}
