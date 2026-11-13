// =============================================================================
// MOCK API — Hàng đợi ký gửi (queue AUCTION, task_type CONSIGNMENT_REQUEST)
//   29 hồ sơ: 19 OPEN, 7 IN_PROGRESS (1 do tài khoản đang đăng nhập giữ), 3 DONE hôm nay.
//   Hàng AUCTION không có lease (spec v0.6) nên lease_expires_at luôn null.
// =============================================================================
import type {
  ConsignmentQueueItem,
  ConsignmentQueueParams,
  ConsignmentQueueResponse,
  ConsignmentQueueTab,
  OwnerTier,
} from '../../types/staffAuction'
import { ApiError } from '../apiError'
import { getMockSessionUser } from './authMock'
import { MOCK_PRODUCT_IMAGE } from './mockAssets'
import { mockDelay } from './mockUtils'

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=400&q=80`
const agoMs = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

type Template = [title: string, category: string, note: string, image: string, owner: string, tier: OwnerTier | null, price: number]

const TEMPLATES: Template[] = [
  ['Bình gốm Chu Đậu thời Lê Sơ vẽ men lam', 'Cổ vật gốm sứ', 'Niên đại thế kỷ XV', img('photo-1578749556568-bc2c40e68b61'), 'Nguyễn Đình Bách', 'VIP_DIAMOND', 650_000_000],
  ['Đồng hồ Rolex Cosmograph Daytona Oyster', 'Đồng hồ cao cấp', 'Fullbox 2023', img('photo-1523170335258-f5ed11844a49'), 'Trần Minh Trí', 'VIP_GOLD', 820_000_000],
  ['Tượng Phật Bà Quan Thế Âm gỗ trắc TK 19', 'Điêu khắc gỗ quý', 'Cao 48cm', MOCK_PRODUCT_IMAGE, 'Lê Hoàng Quân', 'TRUSTED', 380_000_000],
  ['Bộ trang sức Ngọc Bích Jadeite A-Grade', 'Trang sức đá quý', 'Chứng thư GIA', img('photo-1599643478518-a784e5dc4c8f'), 'Phạm Thị Mai Hoa', 'VIP_DIAMOND', 1_450_000_000],
  ['Tranh sơn mài "Hoàng Hôn Cố Đô"', 'Hội họa sơn mài', 'Kích thước 120x80cm', img('photo-1578301978693-85fa9c0320b9'), 'Bùi Phương Thảo', 'COLLECTOR', 420_000_000],
  ['Túi Hermès Kelly 28 Epsom', 'Túi xách hàng hiệu', 'Hóa đơn gốc 2022', img('photo-1584917865442-de89df76afd3'), 'Đỗ Khánh Linh', 'VIP_GOLD', 560_000_000],
  ['Máy ảnh Leica M6 TTL bản Titan', 'Máy ảnh cổ', 'Hoạt động tốt', img('photo-1516035069371-29a1b244cc32'), 'Vũ Thành Nam', null, 145_000_000],
  ['Nhẫn kim cương Cartier 2.1ct', 'Trang sức kim cương', 'Chứng thư GIA', img('photo-1605100804763-247f67b3557e'), 'Hoàng Gia Huy', 'VIP_DIAMOND', 980_000_000],
  ['Đồng hồ Omega Speedmaster Moonwatch', 'Đồng hồ cao cấp', 'Sản xuất 1969', img('photo-1547996160-81dfa63595aa'), 'Ngô Bảo Châu', 'TRUSTED', 310_000_000],
  ['Đĩa sứ men rạn thời Nguyễn', 'Cổ vật gốm sứ', 'Đường kính 32cm', img('photo-1578749556568-bc2c40e68b61'), 'Bảo tàng tư nhân Hồn Việt', 'COLLECTOR', 230_000_000],
]

const OTHER_APPRAISERS = ['Trịnh Văn Long', 'Mai Quỳnh Anh', 'Đặng Hữu Phước']
const CREATED_MINUTES = [15, 35, 60, 90, 120]

function buildQueue(): ConsignmentQueueItem[] {
  const me = getMockSessionUser()
  return Array.from({ length: 29 }, (_, i) => {
    const [title, category, note, image_url, owner_name, owner_tier, price] = TEMPLATES[i % TEMPLATES.length]
    const round = Math.floor(i / TEMPLATES.length)
    // i = 0: người dùng demo đang giữ; 1–6: chuyên viên khác đang định giá; 26–28: đã duyệt hôm nay
    const status = i <= 6 ? 'IN_PROGRESS' : i >= 26 ? 'DONE' : 'OPEN'
    const createdMinutes = CREATED_MINUTES[i] ?? 120 + i * 37
    const assignee =
      status === 'OPEN'
        ? null
        : i === 0 && me
          ? { user_id: me.user_id, full_name: me.full_name ?? me.user_name }
          : { user_id: `stf-${i % OTHER_APPRAISERS.length}`, full_name: OTHER_APPRAISERS[i % OTHER_APPRAISERS.length] }
    return {
      task_id: `tsk-auc-${900 - i}`,
      consignment_id: `cs-${900 - i}`,
      title: round ? `${title} (lô ${round + 1})` : title,
      category,
      note,
      image_url,
      owner_name,
      owner_tier,
      proposed_price: price + round * 15_000_000,
      insured_value: Math.round((price * 0.05) / 100_000) * 100_000,
      status,
      assignee,
      created_at: agoMs(createdMinutes),
      claimed_at: status === 'OPEN' ? null : agoMs(Math.max(1, Math.min(i === 0 ? 14 : 10 + i * 4, createdMinutes - 1))),
      lease_expires_at: null,
    } satisfies ConsignmentQueueItem
  })
}

let queue: ConsignmentQueueItem[] | null = null
const getQueue = () => (queue ??= buildQueue())

const TIER_RANK: Record<OwnerTier, number> = { VIP_DIAMOND: 0, VIP_GOLD: 1, COLLECTOR: 2, TRUSTED: 2 }
const tierRank = (t: OwnerTier | null) => (t ? TIER_RANK[t] : 2)
const oldestFirst = (a: ConsignmentQueueItem, b: ConsignmentQueueItem) => Date.parse(a.created_at) - Date.parse(b.created_at)
/** Thứ tự nhận việc: VIP Diamond → VIP Gold → còn lại, cùng hạng thì FIFO */
const byPriority = (a: ConsignmentQueueItem, b: ConsignmentQueueItem) => tierRank(a.owner_tier) - tierRank(b.owner_tier) || oldestFirst(a, b)

/** Ở tab "Tất cả": hồ sơ mình đang giữ → chờ nhận việc → người khác đang định giá → đã duyệt */
const statusRank = (it: ConsignmentQueueItem) =>
  it.status === 'IN_PROGRESS' && isMockTaskMine(it) ? 0 : it.status === 'OPEN' ? 1 : it.status === 'IN_PROGRESS' ? 2 : 3

const SORTERS: Record<ConsignmentQueueParams['sort'], (a: ConsignmentQueueItem, b: ConsignmentQueueItem) => number> = {
  PRIORITY: (a, b) => statusRank(a) - statusRank(b) || byPriority(a, b),
  OLDEST: oldestFirst,
  NEWEST: (a, b) => oldestFirst(b, a),
  PRICE_DESC: (a, b) => b.proposed_price - a.proposed_price,
}

export function isMockTaskMine(item: ConsignmentQueueItem) {
  const me = getMockSessionUser()
  return !!me && !!item.assignee && String(item.assignee.user_id) === String(me.user_id)
}

export async function listConsignmentQueue(params: ConsignmentQueueParams): Promise<ConsignmentQueueResponse> {
  await mockDelay()
  const all = getQueue()
  const q = params.q?.trim().toLowerCase()
  const matches = all.filter(
    (it) =>
      (!params.category || it.category === params.category) &&
      (!q || [it.title, it.owner_name, it.category, it.note].some((v) => v.toLowerCase().includes(q))),
  )
  const counts: Record<ConsignmentQueueTab, number> = {
    ALL: matches.length,
    OPEN: matches.filter((it) => it.status === 'OPEN').length,
    IN_PROGRESS: matches.filter((it) => it.status === 'IN_PROGRESS').length,
    DONE: matches.filter((it) => it.status === 'DONE').length,
  }
  const rows = matches.filter((it) => params.tab === 'ALL' || it.status === params.tab).sort(SORTERS[params.sort] ?? byPriority)
  const size = Math.max(1, params.size)
  const totalPages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(Math.max(1, params.page), totalPages)
  const open = all.filter((it) => it.status === 'OPEN')
  const inProgress = all.filter((it) => it.status === 'IN_PROGRESS')
  const next = [...open].sort(byPriority)[0]
  return {
    synced_at: new Date().toISOString(),
    summary: {
      open: open.length,
      open_new_today: 4,
      in_progress: inProgress.length,
      appraisers: new Set(inProgress.map((it) => String(it.assignee?.user_id))).size,
      done_today: all.filter((it) => it.status === 'DONE').length,
      sla_rate: 1,
      estimated_floor_value: 3_720_000_000,
      batch_target_value: 4_500_000_000,
      batch_label: 'Đợt 1/2026',
    },
    counts,
    categories: [...new Set(all.map((it) => it.category))],
    next_up: next ? { task_id: next.task_id, title: next.title } : null,
    mine: inProgress.filter(isMockTaskMine).map((it) => ({ ...it })),
    data: rows.slice((page - 1) * size, page * size).map((it) => ({ ...it })),
    pagination: { page, size, total_items: rows.length, total_pages: totalPages },
  }
}

function claim(item: ConsignmentQueueItem | undefined): ConsignmentQueueItem {
  const me = getMockSessionUser()
  if (!me) throw new ApiError(401, 'Bạn chưa đăng nhập')
  if (!item) throw new ApiError(404, 'Không tìm thấy hồ sơ')
  if (item.status !== 'OPEN') throw new ApiError(409, 'Hồ sơ đã được người khác nhận')
  item.status = 'IN_PROGRESS'
  item.assignee = { user_id: me.user_id, full_name: me.full_name ?? me.user_name }
  item.claimed_at = new Date().toISOString()
  return { ...item }
}

export async function claimNextConsignment(): Promise<ConsignmentQueueItem> {
  await mockDelay()
  const next = getQueue().filter((it) => it.status === 'OPEN').sort(byPriority)[0]
  if (!next) throw new ApiError(404, 'Hàng đợi hiện không còn hồ sơ chờ nhận')
  return claim(next)
}

export async function claimConsignment(taskId: string): Promise<ConsignmentQueueItem> {
  await mockDelay()
  return claim(getQueue().find((it) => it.task_id === taskId))
}

export async function releaseConsignment(taskId: string): Promise<ConsignmentQueueItem> {
  await mockDelay()
  const item = getQueue().find((it) => it.task_id === taskId)
  if (!item) throw new ApiError(404, 'Không tìm thấy hồ sơ')
  if (item.status !== 'IN_PROGRESS') throw new ApiError(409, 'Hồ sơ không ở trạng thái đang xử lý')
  if (!isMockTaskMine(item)) throw new ApiError(403, 'Bạn không giữ hồ sơ này')
  item.status = 'OPEN'
  item.assignee = null
  item.claimed_at = null
  item.lease_expires_at = null
  return { ...item }
}

/** Dùng cho mock thẩm định: tra hồ sơ trong hàng đợi theo consignment_id (bản gốc, có thể sửa trạng thái) */
export function findMockQueueItem(consignmentId: string): ConsignmentQueueItem | undefined {
  return getQueue().find((it) => it.consignment_id === consignmentId)
}
