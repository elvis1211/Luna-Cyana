// =============================================================================
// MOCK API — Danh sách phiên đấu giá (Staff nhóm AUCTION)
//   34 phiên: 3 đang diễn ra, 12 sắp mở (5 đã chốt danh mục, 7 đang chuẩn bị), 19 đã kết thúc.
//   Phiên xuất bản từ màn "Tạo phiên" được thêm vào đầu danh sách (mất khi tải lại trang).
// =============================================================================
import type { SessionDraft, SessionKind, SessionListItem, SessionListParams, SessionListResponse, SessionStatus, SessionTab } from '../../types/staffAuction'
import { mockDelay } from './mockUtils'
import { findMockLiveSession } from './staffAuctionMock'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const round = (n: number) => Math.round(n / 50_000_000) * 50_000_000

/** Giờ Việt Nam `hh:mm` của ngày cách hôm nay `days` ngày */
function eveningVn(days: number, hh: number, mm: number) {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + days * DAY))
  return Date.parse(`${ymd}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+07:00`)
}

type Theme = [name: string, category: string, host: string, kind: SessionKind]
const THEMES: Theme[] = [
  ['Tuyệt tác Đồng hồ & Trang sức Hoàng gia', 'Đồng hồ & Đá quý', 'Phan Thanh Bình', 'SPECIAL'],
  ['Di sản & Cổ vật Gốm sứ Á Đông', 'Cổ vật gốm sứ', 'Trần Đình Long', 'REGULAR'],
  ['Hội họa Cận đại & Đương đại Việt Nam', 'Hội họa & Điêu khắc', 'Nguyễn Lan Vy', 'SPECIAL'],
  ['Kim cương & Đá quý Tự nhiên Quốc tế', 'Kim cương màu GIA', 'Lê Hoàng Sơn', 'REGULAR'],
  ['Bộ sưu tập Rượu vang hiếm Bordeaux & Burgundy', 'Vang & Rượu mạnh', 'Đỗ Minh Khang', 'REGULAR'],
  ['Túi xách & Phụ kiện Hàng hiệu', 'Túi xách hàng hiệu', 'Vũ Thu Hà', 'REGULAR'],
  ['Máy ảnh & Thiết bị Quang học Cổ điển', 'Máy ảnh cổ', 'Ngô Bảo Châu', 'REGULAR'],
  ['Đêm Sưu tầm Tổng hợp', 'Tổng hợp', 'Phan Thanh Bình', 'SPECIAL'],
]

const LIVE_LOTS = ['lot-901', 'lot-894', 'lot-872']
const LIVE_NOTES = ['Đang ghi nhận 14 lượt bid/phút', 'Đang ghi nhận 9 lượt bid/phút', 'Đang ghi nhận 6 lượt bid/phút']
const LOCKED_NOTE = (n: number) => `Đã khóa cọc ${n} người tham gia`
const PREP_NOTES = ['Đang bổ sung chứng thư bản quyền', 'Chờ chủ hàng xác nhận giá', 'Đang chụp ảnh catalogue', 'Chờ duyệt lời tựa']

function build(): SessionListItem[] {
  const now = Date.now()
  const list: SessionListItem[] = []
  for (let i = 0; i < 34; i++) {
    const [theme, category, host, kind] = THEMES[i % THEMES.length]
    const edition = Math.floor(i / THEMES.length)
    const status: SessionStatus = i < 3 ? 'LIVE' : i < 8 ? 'LOCKED' : i < 15 ? 'PREPARING' : i < 19 ? 'CLOSED' : 'SETTLED'
    const lotCount = 12 + ((i * 7) % 14)
    const opening = round(9_000_000_000 + ((i * 3_700_000_000) % 45_000_000_000))
    // Phiên sắp mở cách nhau 1–2 ngày; phiên đã kết thúc lùi dần về quá khứ
    const start =
      status === 'LIVE'
        ? now - (40 + i * 25) * 60_000
        : eveningVn(i < 15 ? Math.ceil((i - 2) * 1.5) : -(i - 14) * 2, 19 + (i % 2), i % 3 === 0 ? 30 : 0)
    const ended = status === 'CLOSED' || status === 'SETTLED'
    const sold = ended ? Math.max(1, lotCount - (i % 3)) : null
    const live = status === 'LIVE' ? findMockLiveSession(LIVE_LOTS[i]) : undefined
    list.push({
      session_id: `ses-${40 - i}`,
      name: edition ? `${theme} · Kỳ ${edition + 1}` : theme,
      host_name: host,
      kind,
      category_label: category,
      lot_count: lotCount,
      lots_sold: sold,
      starts_at: new Date(start).toISOString(),
      ends_at: new Date(start + 3 * HOUR).toISOString(),
      status,
      total_opening: opening,
      hammer_total: ended ? round(opening * (1.05 + (i % 5) * 0.06)) : null,
      ops_note:
        status === 'LIVE'
          ? LIVE_NOTES[i]
          : status === 'LOCKED'
            ? LOCKED_NOTE(40 + i * 9)
            : status === 'PREPARING'
              ? PREP_NOTES[i % PREP_NOTES.length]
              : status === 'CLOSED'
                ? 'Đang đối soát thanh toán người thắng'
                : 'Hoàn tất bàn giao kho',
      live_lot: live
        ? { auction_id: live.auction_id, lot_no: 4 + i, title: live.title, image_url: live.image_url, current_price: live.current_price, ends_at: live.ends_at }
        : null,
      registered_bidders: status === 'PREPARING' ? 0 : 40 + i * 9,
    })
  }
  return list
}

let sessions: SessionListItem[] | null = null
const all = () => (sessions ??= build())

/** Gọi từ mock "Tạo phiên" khi xuất bản thành công */
export function addPublishedSession(id: string, draft: SessionDraft, totalOpening: number) {
  all().unshift({
    session_id: id,
    name: draft.name,
    host_name: 'Bạn',
    kind: 'SPECIAL',
    category_label: draft.categories.join(' & ') || 'Tổng hợp',
    lot_count: draft.lot_ids.length,
    lots_sold: null,
    starts_at: draft.starts_at,
    ends_at: draft.ends_at,
    status: 'LOCKED',
    total_opening: totalOpening,
    hammer_total: null,
    ops_note: 'Vừa xuất bản, đang mở đăng ký cọc',
    live_lot: null,
    registered_bidders: 0,
  })
}

const TAB_STATUSES: Record<SessionTab, SessionStatus[]> = {
  ALL: ['LIVE', 'LOCKED', 'PREPARING', 'CLOSED', 'SETTLED'],
  LIVE: ['LIVE'],
  UPCOMING: ['LOCKED', 'PREPARING'],
  ENDED: ['CLOSED', 'SETTLED'],
  DRAFT: ['DRAFT'],
}

export async function listSessions(params: SessionListParams): Promise<SessionListResponse> {
  await mockDelay()
  const now = Date.now()
  // Đồng bộ giá lô đang gõ búa từ mock giám sát/dashboard
  for (const s of all()) {
    if (!s.live_lot) continue
    const live = findMockLiveSession(s.live_lot.auction_id)
    if (live) s.live_lot = { ...s.live_lot, current_price: live.current_price, ends_at: live.ends_at }
  }
  const q = params.q?.trim().toLowerCase()
  const matches = all().filter(
    (s) =>
      (!params.status || s.status === params.status) &&
      (!params.kind || s.kind === params.kind) &&
      (!q || [s.name, s.host_name, s.category_label].some((v) => v.toLowerCase().includes(q))),
  )
  const counts = Object.fromEntries(
    (Object.keys(TAB_STATUSES) as SessionTab[]).map((t) => [t, matches.filter((s) => TAB_STATUSES[t].includes(s.status)).length]),
  ) as Record<SessionTab, number>
  const rank: Record<SessionStatus, number> = { LIVE: 0, LOCKED: 1, PREPARING: 1, CLOSED: 2, SETTLED: 2, DRAFT: 3 }
  const rows = matches
    .filter((s) => TAB_STATUSES[params.tab].includes(s.status))
    .sort((a, b) =>
      params.sort === 'VALUE_DESC'
        ? (b.hammer_total ?? b.total_opening) - (a.hammer_total ?? a.total_opening)
        : rank[a.status] - rank[b.status] || Math.abs(Date.parse(a.starts_at) - now) - Math.abs(Date.parse(b.starts_at) - now),
    )
  const size = Math.max(1, params.size)
  const totalPages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(Math.max(1, params.page), totalPages)
  const list = all()
  const ended = list.filter((s) => s.lots_sold != null)
  const soldRate = ended.reduce((n, s) => n + (s.lots_sold ?? 0), 0) / Math.max(1, ended.reduce((n, s) => n + s.lot_count, 0))
  return {
    kpis: {
      live_now: list.filter((s) => s.status === 'LIVE').length,
      sessions_today: 8,
      lots_waiting_week: list.filter((s) => s.status === 'LOCKED' || s.status === 'PREPARING').reduce((n, s) => n + s.lot_count, 0),
      appraisal_complete_rate: 1,
      opening_total: list.filter((s) => s.status !== 'SETTLED').reduce((n, s) => n + s.total_opening, 0),
      opening_growth: 0.142,
      hammer_rate: soldRate,
      hammer_target: 0.85,
    },
    month_label: new Intl.DateTimeFormat('en-GB', { month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(now),
    month_expected_revenue: ended.slice(0, 6).reduce((n, s) => n + (s.hammer_total ?? 0), 0),
    counts,
    data: rows.slice((page - 1) * size, page * size).map((s) => ({ ...s })),
    pagination: { page, size, total_items: rows.length, total_pages: totalPages },
  }
}
