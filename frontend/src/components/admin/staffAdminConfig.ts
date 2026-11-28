// Hằng số và hàm tiện ích của khu Admin quản lý 5 nhóm Staff (Luna Cyana).
import type { AdminStaff, AdminTask, AdminTaskType, AuditAction } from '../../types/adminStaff'
import type { StaffGroupCode } from '../../types/user'

export const adminCard = 'rounded-lg border border-luna-line bg-luna-elevated/40'
export const adminTag = 'luna-num inline-flex shrink-0 items-center rounded-sm border px-2 py-0.5 text-xs leading-4'
export const adminPill = 'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium leading-4'

/** 5 nhóm Staff độc lập: mỗi nhóm có hàng đợi task riêng, không chia việc cho nhau */
export const GROUP_META: Record<StaffGroupCode, { label: string; icon: string; description: string }> = {
  REVIEW: { label: 'Kiểm duyệt', icon: 'fact_check', description: 'Duyệt sản phẩm Seller gửi vào kho.' },
  OPERATIONS: { label: 'Kho & Vận hành', icon: 'warehouse', description: 'Nhận hàng nhập kho, xuất kho và bàn giao vận chuyển.' },
  AUCTION: { label: 'Đấu giá', icon: 'gavel', description: 'Định giá ký gửi, thiết lập và duyệt phiên đấu giá.' },
  FINANCE: { label: 'Tài chính', icon: 'payments', description: 'Duyệt giải ngân, đối soát COD và báo cáo doanh thu.' },
  SUPPORT: { label: 'Chăm sóc khách hàng', icon: 'support_agent', description: 'Tiếp nhận và xử lý yêu cầu, khiếu nại.' },
}

/** Màu chip mã nhóm trên bảng nhân viên (theo mockup Quản lý nhân viên) */
export const GROUP_CHIP: Record<StaffGroupCode, string> = {
  REVIEW: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary',
  SUPPORT: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary-soft',
  FINANCE: 'border-luna-success/40 bg-luna-success/10 text-luna-success',
  OPERATIONS: 'border-luna-teal bg-luna-teal/25 text-luna-text',
  AUCTION: 'border-luna-body/40 bg-luna-body/10 text-luna-body',
}

/** Quyền của từng nhóm theo V23 (API_LIST v0.6, S-01) — hiển thị ở phần chính sách phân quyền */
export const GROUP_PERMISSIONS: Record<StaffGroupCode, string[]> = {
  SUPPORT: ['TASK.VIEW', 'TASK.CLAIM', 'Các quyền xem'],
  REVIEW: ['TASK.VIEW', 'TASK.CLAIM', 'PRODUCT.REVIEW', 'PRODUCT.APPROVE', 'PRODUCT.REJECT'],
  AUCTION: ['TASK.VIEW', 'TASK.CLAIM', 'CONSIGNMENT.VIEW', 'CONSIGNMENT.PROPOSE', 'AUCTION.SETUP', 'AUCTION.SCHEDULE', 'AUCTION.CANCEL', 'AUCTION.VIEW', 'AUCTION.REVIEW', 'AUCTION.APPROVE', 'AUCTION.REJECT'],
  OPERATIONS: ['TASK.VIEW', 'TASK.CLAIM', 'INBOUND.VIEW', 'INBOUND.RECEIVE', 'OUTBOUND.VIEW', 'OUTBOUND.DISPATCH'],
  FINANCE: ['TASK.VIEW', 'TASK.CLAIM', 'PAYOUT.VIEW', 'PAYOUT.APPROVE', 'REPORT.REVENUE.VIEW'],
}

export const SCOPE_LABEL = { ASSIGNED: 'Việc được giao', ALL: 'Toàn sàn' } as const

export const GROUP_ORDER: StaffGroupCode[] = ['REVIEW', 'OPERATIONS', 'AUCTION', 'FINANCE', 'SUPPORT']

export const isStaffGroup = (value: string | null): value is StaffGroupCode => GROUP_ORDER.includes(value as StaffGroupCode)

export const TASK_TYPE_LABEL: Record<AdminTaskType, string> = {
  PRODUCT_REVIEW: 'Duyệt sản phẩm mới',
  PRODUCT_REVISION_REVIEW: 'Duyệt bản chỉnh sửa',
  AUCTION_REVIEW: 'Duyệt phiên đấu giá',
  CONSIGNMENT_REQUEST: 'Yêu cầu ký gửi',
  INBOUND_RECEIVE: 'Nhận hàng nhập kho',
  OUTBOUND_DISPATCH: 'Xuất kho & bàn giao',
  SUPPORT_REQUEST: 'Yêu cầu hỗ trợ',
  PAYOUT_APPROVAL: 'Duyệt giải ngân',
  REFUND_APPROVAL: 'Hoàn tiền khiếu nại',
  RETURN_REVIEW: 'Xem xét hàng trả',
  GHN_CLAIM_REVIEW: 'Khiếu nại GHN',
  REPUTATION_APPEAL: 'Khiếu nại điểm uy tín',
  ORDER_PICKUP_DELAY: 'GHN chưa lấy hàng',
  ORDER_CANCEL_REVIEW: 'Xét lý do huỷ đơn',
  PREMIUM_CHECK: 'Kiểm tra hàng Premium',
  RELIST_INQUIRY: 'Hỏi đấu giá lại',
  CONSIGNMENT_RETURN: 'Trả hàng ký gửi',
}

export type Tone = 'cyan' | 'coral' | 'plain' | 'muted'
export const TONE: Record<Tone, string> = {
  cyan: 'border-luna-primary/40 bg-luna-primary/5 text-luna-primary',
  coral: 'border-luna-danger/40 bg-luna-danger-fill/70 text-luna-danger',
  plain: 'border-white/10 bg-luna-card text-luna-text',
  muted: 'border-white/5 bg-transparent text-luna-muted',
}

export const AUDIT_ACTION: Record<AuditAction, { label: string; tone: Tone }> = {
  TASK_CLAIMED: { label: 'Nhận task', tone: 'plain' },
  TASK_RELEASED: { label: 'Trả / thu hồi task', tone: 'muted' },
  TASK_LEASE_EXPIRED: { label: 'Hết hạn giữ task', tone: 'coral' },
  TASK_REASSIGNED: { label: 'Giao lại task', tone: 'cyan' },
  PRODUCT_APPROVED: { label: 'Duyệt sản phẩm', tone: 'cyan' },
  PRODUCT_REJECTED: { label: 'Từ chối sản phẩm', tone: 'coral' },
  PROPOSAL_CREATED: { label: 'Đề xuất giá', tone: 'plain' },
  AUCTION_SCHEDULED: { label: 'Lên lịch phiên', tone: 'cyan' },
  AUCTION_CANCELLED: { label: 'Huỷ phiên', tone: 'coral' },
  INBOUND_RECEIVED: { label: 'Nhận hàng', tone: 'plain' },
  INBOUND_DISCREPANCY: { label: 'Lệch hàng nhập', tone: 'coral' },
  STAFF_GROUPS_CHANGED: { label: 'Đổi nhóm nhân viên', tone: 'cyan' },
  NOTIFICATION_TEMPLATE_UPDATED: { label: 'Cập nhật mẫu thông báo', tone: 'cyan' },
}

export const TARGET_LABEL: Record<string, string> = {
  TASK: 'Task',
  PRODUCT: 'Sản phẩm',
  CONSIGNMENT: 'Ký gửi',
  AUCTION: 'Phiên đấu giá',
  SHIPMENT: 'Vận đơn',
  USER: 'Nhân viên',
  PAYOUT: 'Giải ngân',
  TEMPLATE: 'Mẫu thông báo',
}

/** Dịch giá trị trạng thái trong nhật ký audit sang tiếng Việt */
export const VALUE_LABEL: Record<string, string> = {
  OPEN: 'Đang chờ nhận',
  IN_PROGRESS: 'Đang xử lý',
  DONE: 'Hoàn tất',
  CANCELLED: 'Đã huỷ',
  PENDING_REVIEW: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  SCHEDULED: 'Đã lên lịch',
  ...Object.fromEntries(Object.entries(GROUP_META).map(([code, meta]) => [code, meta.label])),
}

const viDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })
/** "04/10/2026" theo giờ Việt Nam */
export const formatViDate = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : viDate.format(d)
}

/**
 * Đặc tả 9.3: hàng không lease (AUCTION/SUPPORT/FINANCE/OPERATIONS) 24 giờ không có thao tác thì cảnh báo Admin.
 * Cùng mốc với cảnh báo TASK_IDLE của backend (app task idle-alert-after, mặc định 24 giờ), tính từ lần thao tác cuối.
 */
export const IDLE_MS = 24 * 60 * 60 * 1000

/** Task cần Admin để mắt: REVIEW đã hết lease, hoặc hàng không lease im lặng quá 24 giờ */
export function isTaskStale(task: AdminTask, now: number) {
  if (task.status !== 'IN_PROGRESS') return false
  if (task.lease_expires_at) return Date.parse(task.lease_expires_at) <= now
  const last = task.last_activity_at ?? task.claimed_at
  return last !== null && last !== undefined && now - Date.parse(last) >= IDLE_MS
}

/** "5 phút trước", "3 giờ trước", "2 ngày trước" */
export function timeAgo(iso: string | null, now: number) {
  if (!iso) return '—'
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  if (minutes < 1) return 'vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  return `${Math.floor(hours / 24)} ngày trước`
}

export const staffName = (s: Pick<AdminStaff, 'full_name' | 'user_name'>) => s.full_name || s.user_name

export function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  const pick = parts.length > 1 ? [parts[parts.length - 2], parts[parts.length - 1]] : parts
  return pick.map((p) => p[0] ?? '').join('').toUpperCase()
}
