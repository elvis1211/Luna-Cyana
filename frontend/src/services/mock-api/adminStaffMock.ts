// Mock API — Admin quản lý 5 nhóm Staff (S-01), điều phối task (S-03) và audit log (S-02).
// Dữ liệu sống trong bộ nhớ: giao lại / thu hồi / đổi nhóm cập nhật luôn danh sách task và ghi audit.
import { ApiError } from '../apiError'
import type {
  AdminStaff,
  AdminStaffList,
  AdminStaffParams,
  AdminStaffSummary,
  SetStaffLockResult,
  AdminTask,
  AdminTaskList,
  AdminTaskParams,
  AdminTaskType,
  AuditAction,
  AuditLog,
  AuditLogList,
  AuditLogParams,
  QueueSummaryResponse,
  SetStaffGroupsResult,
  TaskQueue,
} from '../../types/adminStaff'
import type { GroupPolicy, GroupPolicyList, GroupPolicyUpdate, PolicyGroup } from '../../types/permission'
import type { StaffGroupCode } from '../../types/user'
import { POLICY_ORDER, PERMISSION_BY_CODE, defaultPolicy, ownsPermission } from '../../components/admin/permissionCatalog'
import { mockDelay } from './mockUtils'

const GROUPS: StaffGroupCode[] = ['REVIEW', 'OPERATIONS', 'AUCTION', 'FINANCE', 'SUPPORT']
const REVIEW_LEASE_MS = 2 * 60 * 60 * 1000
const ADMIN = { user_id: 'USR-4', user_name: 'admin_demo' }

const now = Date.now()
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString()

const staff: AdminStaff[] = [
  { user_id: 'USR-3', user_name: 'staff_demo', user_mail: 'staff@gmail.com', full_name: 'Trần Nhật Minh', staff_groups: ['REVIEW'], is_locked: false, created_at: ago(60 * 24 * 40) },
  { user_id: 'USR-9', user_name: 'staff.review2', user_mail: 'review2@nexus.local', full_name: 'Phạm Thu Hà', staff_groups: ['REVIEW'], is_locked: false, created_at: ago(60 * 24 * 21) },
  { user_id: 'USR-10', user_name: 'staff.review3', user_mail: 'review3@nexus.local', full_name: 'Ngô Đức Anh', staff_groups: ['REVIEW', 'SUPPORT'], is_locked: false, created_at: ago(60 * 24 * 12) },
  { user_id: 'USR-5', user_name: 'ops_demo', user_mail: 'ops@gmail.com', full_name: 'Hoàng Nam', staff_groups: ['OPERATIONS'], is_locked: false, created_at: ago(60 * 24 * 38) },
  { user_id: 'USR-11', user_name: 'staff.ops2', user_mail: 'ops2@nexus.local', full_name: 'Vũ Minh Khoa', staff_groups: ['OPERATIONS'], is_locked: false, created_at: ago(60 * 24 * 9) },
  { user_id: 'USR-6', user_name: 'auction_demo', user_mail: 'auction@gmail.com', full_name: 'Lê Hoàng Sơn', staff_groups: ['AUCTION'], is_locked: false, created_at: ago(60 * 24 * 35) },
  { user_id: 'USR-12', user_name: 'staff.auction2', user_mail: 'auction2@nexus.local', full_name: 'Đặng Bảo Ngọc', staff_groups: ['AUCTION'], is_locked: true, created_at: ago(60 * 24 * 30) },
  { user_id: 'USR-7', user_name: 'finance_demo', user_mail: 'finance@gmail.com', full_name: 'Mai Linh', staff_groups: ['FINANCE'], is_locked: false, created_at: ago(60 * 24 * 33) },
  { user_id: 'USR-13', user_name: 'staff.finance2', user_mail: 'finance2@nexus.local', full_name: 'Trịnh Quốc Bảo', staff_groups: ['FINANCE'], is_locked: false, created_at: ago(60 * 24 * 6) },
  { user_id: 'USR-8', user_name: 'support_demo', user_mail: 'support@gmail.com', full_name: 'Minh Trang', staff_groups: ['SUPPORT'], is_locked: false, created_at: ago(60 * 24 * 31) },
  { user_id: 'USR-14', user_name: 'staff.support2', user_mail: 'support2@nexus.local', full_name: 'Lý Gia Hân', staff_groups: ['SUPPORT'], is_locked: false, created_at: ago(60 * 24 * 3) },
]

// Thông tin bổ sung cho màn Quản lý nhân viên (chức danh, phạm vi, lần đăng nhập cuối)
const PROFILE: Record<string, [string, AdminStaff['scope'], number | null]> = {
  'USR-3': ['Thẩm định viên trưởng', 'ALL', 5],
  'USR-9': ['Thẩm định viên', 'ASSIGNED', 2],
  'USR-10': ['Thẩm định viên', 'ASSIGNED', 60 * 3],
  'USR-5': ['Thủ kho & GHN', 'ASSIGNED', 60 * 2],
  'USR-11': ['Nhân viên kho', 'ASSIGNED', 60 * 26],
  'USR-6': ['Điều phối viên', 'ALL', 30],
  'USR-12': ['Chuyên viên giám sát', 'ASSIGNED', 60 * 48],
  'USR-7': ['Đối soát viên', 'ALL', 1],
  'USR-13': ['Đối soát viên', 'ASSIGNED', 60 * 5],
  'USR-8': ['Chuyên viên CSKH', 'ALL', 12],
  'USR-14': ['Chuyên viên CSKH', 'ASSIGNED', 4],
}
for (const s of staff) {
  const [position, scope, minutes] = PROFILE[s.user_id] ?? [null, 'ASSIGNED', null]
  s.position = position
  s.scope = scope
  s.last_login_at = minutes === null ? null : ago(minutes)
  s.is_online = !s.is_locked && minutes !== null && minutes <= 5
}

let taskSeq = 100
function task(
  queue: TaskQueue,
  task_type: AdminTaskType,
  title: string,
  createdMinutesAgo: number,
  holder?: { id: string; claimedMinutesAgo: number },
): AdminTask {
  taskSeq += 1
  const person = holder && staff.find((s) => s.user_id === holder.id)
  const claimed = holder ? ago(holder.claimedMinutesAgo) : null
  return {
    task_id: `TSK-${taskSeq}`,
    queue,
    task_type,
    ref_type: queue === 'FINANCE' ? 'PAYOUT' : queue === 'OPERATIONS' ? 'SHIPMENT' : queue === 'SUPPORT' ? 'COMPLAINT' : 'PRODUCT',
    ref_id: `REF-${taskSeq}`,
    title,
    status: holder ? 'IN_PROGRESS' : 'OPEN',
    assignee: person ? { user_id: person.user_id, user_name: person.user_name } : null,
    claimed_at: claimed,
    lease_expires_at: holder && queue === 'REVIEW' ? new Date(Date.parse(claimed!) + REVIEW_LEASE_MS).toISOString() : null,
    sla_due_at: null,
    created_at: ago(createdMinutesAgo),
  }
}

const tasks: AdminTask[] = [
  task('REVIEW', 'PRODUCT_REVIEW', 'Rolex Daytona 116500LN', 190, { id: 'USR-3', claimedMinutesAgo: 112 }),
  task('REVIEW', 'PRODUCT_REVISION_REVIEW', 'Leica M6 TTL 0.72 Black', 150, { id: 'USR-9', claimedMinutesAgo: 35 }),
  task('REVIEW', 'PRODUCT_REVIEW', 'Hermès Kelly 28 Togo', 95),
  task('REVIEW', 'PRODUCT_REVIEW', 'Nike Air Jordan 1 Chicago 1985', 64),
  task('REVIEW', 'PRODUCT_REVISION_REVIEW', 'LEGO Titanic 10294', 22),
  task('OPERATIONS', 'INBOUND_RECEIVE', 'Nhập kho lô đồng hồ Omega Seamaster', 600, { id: 'USR-5', claimedMinutesAgo: 540 }),
  task('OPERATIONS', 'OUTBOUND_DISPATCH', 'Bàn giao GHN đơn Leica M6', 75),
  task('OPERATIONS', 'INBOUND_RECEIVE', 'Nhập kho tranh sơn dầu Bùi Xuân Phái', 40),
  task('AUCTION', 'CONSIGNMENT_REQUEST', 'Ký gửi Patek Philippe Nautilus 5711', 300, { id: 'USR-12', claimedMinutesAgo: 280 }),
  task('AUCTION', 'AUCTION_REVIEW', 'Phiên đấu giá Bình gốm Chu Đậu', 120),
  task('AUCTION', 'CONSIGNMENT_REQUEST', 'Ký gửi nhẫn kim cương 2.1ct GIA', 55),
  task('FINANCE', 'PAYOUT_APPROVAL', 'Giải ngân cho Trần Vĩnh Hưng', 210, { id: 'USR-7', claimedMinutesAgo: 30 }),
  task('FINANCE', 'PAYOUT_APPROVAL', 'Giải ngân cho Đỗ Gia Huy', 160),
  task('FINANCE', 'PAYOUT_APPROVAL', 'Giải ngân cho Bùi Văn Hào', 45),
  task('SUPPORT', 'SUPPORT_REQUEST', 'Khiếu nại hàng không đúng mô tả – Leica M6', 480, { id: 'USR-8', claimedMinutesAgo: 470 }),
  task('SUPPORT', 'SUPPORT_REQUEST', 'Hỏi về phí ký gửi Premium', 90),
  task('SUPPORT', 'SUPPORT_REQUEST', 'Yêu cầu đổi địa chỉ giao hàng', 18),
]

let auditSeq = 500
function audit(
  actor: { user_id: string; user_name: string },
  action: AuditAction,
  target_type: string,
  target_id: string,
  minutesAgo: number,
  extra: Partial<Pick<AuditLog, 'reason' | 'before_data' | 'after_data'>> = {},
): AuditLog {
  auditSeq += 1
  return {
    audit_id: `AUD-${auditSeq}`,
    actor,
    action,
    target_type,
    target_id,
    reason: extra.reason ?? null,
    evidence: null,
    before_data: extra.before_data ?? null,
    after_data: extra.after_data ?? null,
    created_at: ago(minutesAgo),
  }
}

const actor = (userId: string) => {
  const s = staff.find((x) => x.user_id === userId)!
  return { user_id: s.user_id, user_name: s.user_name }
}

const audits: AuditLog[] = [
  audit(actor('USR-9'), 'TASK_CLAIMED', 'TASK', 'TSK-102', 35, { after_data: { status: 'IN_PROGRESS', title: 'Leica M6 TTL 0.72 Black' } }),
  audit(actor('USR-7'), 'TASK_CLAIMED', 'TASK', 'TSK-112', 30, { after_data: { status: 'IN_PROGRESS', title: 'Giải ngân cho Trần Vĩnh Hưng' } }),
  audit(actor('USR-3'), 'PRODUCT_APPROVED', 'PRODUCT', 'PRD-118', 48, { before_data: { review_status: 'PENDING_REVIEW' }, after_data: { review_status: 'APPROVED', title: 'Omega Speedmaster Moonwatch' } }),
  audit(actor('USR-9'), 'PRODUCT_REJECTED', 'PRODUCT', 'PRD-117', 70, { reason: 'Ảnh mờ, thiếu ảnh mặt sau', before_data: { review_status: 'PENDING_REVIEW' }, after_data: { review_status: 'REJECTED', title: 'Canon AE-1 Program' } }),
  audit(actor('USR-6'), 'PROPOSAL_CREATED', 'CONSIGNMENT', 'CSG-31', 95, { after_data: { title: 'Đồng hồ Cartier Santos' } }),
  audit(actor('USR-5'), 'INBOUND_DISCREPANCY', 'SHIPMENT', 'SHP-77', 130, { reason: 'Thiếu hộp và giấy tờ bảo hành', after_data: { title: 'Lô đồng hồ Omega Seamaster' } }),
  audit({ user_id: 'SYSTEM', user_name: 'Hệ thống' }, 'TASK_LEASE_EXPIRED', 'TASK', 'TSK-090', 160, { before_data: { status: 'IN_PROGRESS' }, after_data: { status: 'OPEN', title: 'Seiko Grand GS SBGA211' } }),
  audit(actor('USR-6'), 'AUCTION_SCHEDULED', 'AUCTION', 'AUC-42', 220, { after_data: { status: 'SCHEDULED', title: 'Phiên Rolex Submariner 16610' } }),
  audit(ADMIN, 'STAFF_GROUPS_CHANGED', 'USER', 'USR-10', 60 * 26, { before_data: { staff_groups: ['REVIEW'] }, after_data: { staff_groups: ['REVIEW', 'SUPPORT'], title: 'Ngô Đức Anh' } }),
]

function paginate<T>(items: T[], page = 1, size = 20) {
  const total_pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(Math.max(1, page), total_pages)
  return {
    data: items.slice((current - 1) * size, current * size),
    pagination: { page: current, size, total_items: items.length, total_pages },
  }
}

const clone = <T>(value: T): T => structuredClone(value)

function findTask(taskId: string) {
  const found = tasks.find((t) => t.task_id === taskId)
  if (!found) throw new ApiError(404, 'Không tìm thấy task')
  return found
}

function requireReason(reason: string) {
  const trimmed = reason.trim()
  if (!trimmed) throw new ApiError(400, 'Vui lòng nhập lý do')
  if (trimmed.length > 500) throw new ApiError(400, 'Lý do tối đa 500 ký tự')
  return trimmed
}

export async function listStaff(params: AdminStaffParams = {}): Promise<AdminStaffList> {
  await mockDelay()
  const keyword = params.keyword?.trim().toLowerCase()
  const rows = staff.filter(
    (s) =>
      (!params.group || s.staff_groups.includes(params.group)) &&
      (!params.status || s.is_locked === (params.status === 'LOCKED')) &&
      (!keyword || [s.full_name ?? '', s.user_name, s.user_mail].some((v) => v.toLowerCase().includes(keyword))),
  )
  return clone(paginate(rows, params.page, params.size))
}

export async function getStaffSummary(): Promise<AdminStaffSummary> {
  await mockDelay()
  const locked = staff.filter((s) => s.is_locked).length
  return { total: staff.length, online: staff.filter((s) => s.is_online).length, active: staff.length - locked, locked }
}

export async function setStaffLocked(userId: string, locked: boolean, reason?: string): Promise<SetStaffLockResult> {
  await mockDelay()
  const person = staff.find((s) => s.user_id === userId)
  if (!person) throw new ApiError(404, 'Không tìm thấy nhân viên')
  if (locked && !reason?.trim()) throw new ApiError(400, 'Vui lòng nhập lý do khoá')
  person.is_locked = locked
  if (locked) person.is_online = false
  // Khoá tài khoản thì task đang giữ được thu hồi ngay về OPEN (S-03)
  let released = 0
  if (locked) {
    for (const t of tasks) {
      if (t.status === 'IN_PROGRESS' && t.assignee?.user_id === userId) {
        Object.assign(t, { status: 'OPEN', assignee: null, claimed_at: null, lease_expires_at: null })
        released += 1
      }
    }
  }
  return { user_id: userId, is_locked: locked, released_tasks: released }
}

export async function setStaffGroups(userId: string, staffGroups: StaffGroupCode[]): Promise<SetStaffGroupsResult> {
  await mockDelay()
  if (staffGroups.length === 0 || staffGroups.some((g) => !GROUPS.includes(g))) throw new ApiError(400, 'Nhóm Staff không hợp lệ')
  const person = staff.find((s) => s.user_id === userId)
  if (!person) throw new ApiError(404, 'Không tìm thấy nhân viên')
  const before = [...person.staff_groups]
  person.staff_groups = GROUPS.filter((g) => staffGroups.includes(g))

  // Task đang giữ ở hàng mà Staff mất quyền được thu hồi ngay về OPEN
  let released = 0
  for (const t of tasks) {
    if (t.status === 'IN_PROGRESS' && t.assignee?.user_id === userId && !person.staff_groups.includes(t.queue)) {
      Object.assign(t, { status: 'OPEN', assignee: null, claimed_at: null, lease_expires_at: null })
      released += 1
    }
  }
  audits.unshift(
    audit(ADMIN, 'STAFF_GROUPS_CHANGED', 'USER', userId, 0, {
      before_data: { staff_groups: before },
      after_data: { staff_groups: person.staff_groups, title: person.full_name ?? person.user_name },
    }),
  )
  return { user_id: userId, staff_groups: [...person.staff_groups], released_tasks: released }
}

export async function listTasks(params: AdminTaskParams): Promise<AdminTaskList> {
  await mockDelay()
  const rows = tasks
    .filter((t) => t.queue === params.queue && (params.scope === 'STALE' ? t.status === 'IN_PROGRESS' : params.status ? t.status === params.status : t.status === 'OPEN' || t.status === 'IN_PROGRESS'))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  return clone(paginate(rows, params.page, params.size))
}

export async function getQueueSummary(): Promise<QueueSummaryResponse> {
  await mockDelay()
  return {
    queues: GROUPS.map((queue) => ({
      queue,
      open: tasks.filter((t) => t.queue === queue && t.status === 'OPEN').length,
      in_progress: tasks.filter((t) => t.queue === queue && t.status === 'IN_PROGRESS').length,
    })),
  }
}

export async function reassignTask(taskId: string, assigneeId: string, reason: string): Promise<AdminTask> {
  await mockDelay()
  const t = findTask(taskId)
  const why = requireReason(reason)
  if (t.status !== 'OPEN' && t.status !== 'IN_PROGRESS') throw new ApiError(409, 'Task đã hoàn tất hoặc bị huỷ')
  const person = staff.find((s) => s.user_id === assigneeId)
  if (!person) throw new ApiError(404, 'Không tìm thấy nhân viên')
  if (person.is_locked || !person.staff_groups.includes(t.queue)) throw new ApiError(409, 'Nhân viên không thuộc nhóm của hàng đợi này')
  const before = { status: t.status, assignee: t.assignee?.user_name ?? null }
  const claimed = new Date().toISOString()
  Object.assign(t, {
    status: 'IN_PROGRESS',
    assignee: { user_id: person.user_id, user_name: person.user_name },
    claimed_at: claimed,
    lease_expires_at: t.queue === 'REVIEW' ? new Date(Date.now() + REVIEW_LEASE_MS).toISOString() : null,
  })
  audits.unshift(
    audit(ADMIN, 'TASK_REASSIGNED', 'TASK', taskId, 0, {
      reason: why,
      before_data: before,
      after_data: { status: 'IN_PROGRESS', assignee: person.user_name, title: t.title },
    }),
  )
  return clone(t)
}

export async function revokeTask(taskId: string, reason: string): Promise<AdminTask> {
  await mockDelay()
  const t = findTask(taskId)
  const why = requireReason(reason)
  if (t.status !== 'IN_PROGRESS') throw new ApiError(409, 'Task không ở trạng thái đang xử lý')
  const before = { status: t.status, assignee: t.assignee?.user_name ?? null }
  Object.assign(t, { status: 'OPEN', assignee: null, claimed_at: null, lease_expires_at: null })
  audits.unshift(audit(ADMIN, 'TASK_RELEASED', 'TASK', taskId, 0, { reason: why, before_data: before, after_data: { status: 'OPEN', title: t.title } }))
  return clone(t)
}

export async function listAuditLogs(params: AuditLogParams = {}): Promise<AuditLogList> {
  await mockDelay()
  const rows = audits
    .filter(
      (a) =>
        (!params.actor_id || a.actor.user_id === params.actor_id) &&
        (!params.target_type || a.target_type === params.target_type) &&
        (!params.target_id || a.target_id === params.target_id),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
  return clone(paginate(rows, params.page, params.size))
}

// ── Ma trận quyền (API đề xuất) ──
const policies = new Map<PolicyGroup, GroupPolicyUpdate & { updated_at: string }>(
  POLICY_ORDER.map((g) => [g, { ...defaultPolicy(g), updated_at: ago(60 * 24 * 3) }]),
)

function toPolicy(group: PolicyGroup): GroupPolicy {
  const members = group === 'ADMIN' ? [] : staff.filter((s) => s.staff_groups.includes(group))
  const p = policies.get(group)!
  return {
    group_code: group,
    member_count: group === 'ADMIN' ? 2 : members.length,
    active_count: group === 'ADMIN' ? 2 : members.filter((s) => !s.is_locked).length,
    permissions: [...p.permissions],
    scope: p.scope,
    warehouse: p.warehouse,
    max_concurrent_tasks: p.max_concurrent_tasks,
    updated_at: p.updated_at,
  }
}

export async function listGroupPolicies(): Promise<GroupPolicyList> {
  await mockDelay()
  return { groups: POLICY_ORDER.map(toPolicy) }
}

export async function saveGroupPolicy(group: PolicyGroup, update: GroupPolicyUpdate): Promise<GroupPolicy> {
  await mockDelay()
  if (!policies.has(group)) throw new ApiError(404, 'Không tìm thấy nhóm')
  if (group === 'ADMIN') throw new ApiError(409, 'Quyền của Admin cố định, không chỉnh sửa được')
  // Không cấp quyền của nhóm khác (ranh giới nghiệp vụ) hoặc quyền chỉ Admin có
  const invalid = update.permissions.find((code) => !PERMISSION_BY_CODE[code] || !ownsPermission(group, PERMISSION_BY_CODE[code]))
  if (invalid) throw new ApiError(400, `Quyền ${invalid} không thuộc phạm vi nhóm ${group}`)
  if (update.max_concurrent_tasks !== null && (update.max_concurrent_tasks < 1 || update.max_concurrent_tasks > 20)) {
    throw new ApiError(400, 'Giới hạn task đồng thời từ 1 đến 20')
  }
  policies.set(group, { ...update, permissions: [...update.permissions], updated_at: new Date().toISOString() })
  return toPolicy(group)
}

/** Ghi một dòng audit từ mock khác (vd. can thiệp ngoại lệ) để Nhật ký audit thấy được */
export function recordAudit(
  who: { user_id: string; user_name: string },
  action: AuditAction,
  targetType: string,
  targetId: string,
  reason: string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
) {
  audits.unshift(audit(who, action, targetType, targetId, 0, { reason, before_data: before, after_data: after }))
}
