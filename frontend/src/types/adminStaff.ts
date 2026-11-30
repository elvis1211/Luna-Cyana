// Admin quản lý 5 nhóm Staff độc lập: danh sách Staff, đổi nhóm, điều phối task, nhật ký audit.
// Nguồn: API_LIST_FULL_v0.6 — Admin Staff (S-01), Staff Task / Admin Task (S-03), Admin Audit Log (S-02).
import type { Pagination } from './common'
import type { StaffGroupCode } from './user'

export interface AdminStaff {
  user_id: string
  user_name: string
  user_mail: string
  full_name: string | null
  staff_groups: StaffGroupCode[]
  is_locked: boolean
  created_at: string
  /** Các trường dưới đây là đề xuất bổ sung cho màn Quản lý nhân viên, backend có thể chưa trả */
  /** Chức danh nội bộ, vd. "Thẩm định viên trưởng" */
  position?: string | null
  /** Phạm vi quyền: ASSIGNED = chỉ việc được giao, ALL = toàn sàn (mặc định ASSIGNED) */
  scope?: StaffScope
  last_login_at?: string | null
  /** Có phiên hoạt động trong 5 phút gần nhất */
  is_online?: boolean
}

export type StaffScope = 'ASSIGNED' | 'ALL'
export type StaffStatusFilter = 'ACTIVE' | 'LOCKED'

/** GET /admin/staff/summary (đề xuất) — bộ đếm đầu trang */
export interface AdminStaffSummary {
  total: number
  online: number
  active: number
  locked: number
}

/** PUT /admin/staff/{user_id}/lock (đề xuất) — khoá thì thu hồi task đang xử lý */
export interface SetStaffLockResult {
  user_id: string
  is_locked: boolean
  released_tasks: number
}

export interface AdminStaffParams {
  group?: StaffGroupCode
  keyword?: string
  /** Đề xuất bổ sung */
  status?: StaffStatusFilter
  page?: number
  size?: number
}

export interface AdminStaffList {
  data: AdminStaff[]
  pagination: Pagination
}

/** PUT /admin/staff/{user_id}/groups: task IN_PROGRESS ở hàng bị mất quyền được thu hồi về OPEN */
export interface SetStaffGroupsResult {
  user_id: string
  staff_groups: StaffGroupCode[]
  released_tasks: number
}

/** Hàng đợi task trùng tên nhóm Staff */
export type TaskQueue = StaffGroupCode

export type AdminTaskType =
  | 'PRODUCT_REVIEW'
  | 'PRODUCT_REVISION_REVIEW'
  | 'AUCTION_REVIEW'
  | 'CONSIGNMENT_REQUEST'
  | 'INBOUND_RECEIVE'
  | 'OUTBOUND_DISPATCH'
  | 'SUPPORT_REQUEST'
  | 'PAYOUT_APPROVAL'
  | 'REFUND_APPROVAL'
  | 'RETURN_REVIEW'
  | 'GHN_CLAIM_REVIEW'
  | 'REPUTATION_APPEAL'
  | 'ORDER_PICKUP_DELAY'
  | 'ORDER_CANCEL_REVIEW'
  | 'PREMIUM_CHECK'
  | 'RELIST_INQUIRY'
  | 'CONSIGNMENT_RETURN'

export type AdminTaskStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED'

export interface TaskAssignee {
  user_id: string
  user_name: string
}

export interface AdminTask {
  task_id: string
  queue: TaskQueue
  task_type: AdminTaskType
  ref_type: string
  ref_id: string
  title: string
  status: AdminTaskStatus
  assignee: TaskAssignee | null
  claimed_at: string | null
  /** Chỉ hàng REVIEW có lease 2 giờ; các hàng khác null */
  lease_expires_at: string | null
  sla_due_at: string | null
  created_at: string
  /** Lần thao tác nghiệp vụ gần nhất của người giữ (mốc cảnh báo 24 giờ im lặng) */
  last_activity_at?: string | null
}

export interface AdminTaskParams {
  queue: TaskQueue
  status?: 'OPEN' | 'IN_PROGRESS'
  /** ALL = chỉ task đang mở (OPEN + IN_PROGRESS), không lẫn task đã xong; STALE = task đang xử lý bị giữ quá lâu (backend lọc) */
  scope?: 'ALL' | 'STALE'
  page?: number
  size?: number
}

export interface AdminTaskList {
  data: AdminTask[]
  pagination: Pagination
}

export interface QueueSummary {
  queue: TaskQueue
  open: number
  in_progress: number
  /** Task đang xử lý cần Admin để mắt (hết lease hoặc im lặng quá 24 giờ), backend đếm trên toàn hàng */
  stale?: number
}

export interface QueueSummaryResponse {
  queues: QueueSummary[]
}

export type AuditAction =
  | 'TASK_CLAIMED'
  | 'TASK_RELEASED'
  | 'TASK_LEASE_EXPIRED'
  | 'TASK_REASSIGNED'
  | 'PRODUCT_APPROVED'
  | 'PRODUCT_REJECTED'
  | 'PROPOSAL_CREATED'
  | 'AUCTION_SCHEDULED'
  | 'AUCTION_CANCELLED'
  | 'INBOUND_RECEIVED'
  | 'INBOUND_DISCREPANCY'
  | 'STAFF_GROUPS_CHANGED'
  | 'NOTIFICATION_TEMPLATE_UPDATED'

export interface AuditLog {
  audit_id: string
  actor: TaskAssignee
  action: AuditAction
  target_type: string
  target_id: string
  reason: string | null
  evidence: unknown
  before_data: Record<string, unknown> | null
  after_data: Record<string, unknown> | null
  created_at: string
}

export interface AuditLogParams {
  target_type?: string
  target_id?: string
  actor_id?: string
  page?: number
  size?: number
}

export interface AuditLogList {
  data: AuditLog[]
  pagination: Pagination
}
