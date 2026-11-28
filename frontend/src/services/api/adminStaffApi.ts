// Gọi API thật — Admin quản lý Staff, điều phối task và tra cứu audit (API_LIST_FULL_v0.6, S-01/S-02/S-03)
import type {
  AdminStaffList,
  AdminStaffSummary,
  SetStaffLockResult,
  AdminStaffParams,
  AdminTask,
  AdminTaskList,
  AdminTaskParams,
  AuditLogList,
  AuditLogParams,
  QueueSummaryResponse,
  SetStaffGroupsResult,
} from '../../types/adminStaff'
import type { GroupPolicy, GroupPolicyList, GroupPolicyUpdate, PolicyGroup } from '../../types/permission'
import type { StaffGroupCode } from '../../types/user'
import { request, toQuery } from './httpClient'

const id = (value: string) => encodeURIComponent(value)

/** GET /admin/staff — lọc theo nhóm và từ khoá (tên, email) */
export const listStaff = (params: AdminStaffParams = {}) =>
  request<AdminStaffList>('GET', `/admin/staff${toQuery({ ...params })}`)

/** PUT /admin/staff/{user_id}/groups — thay toàn bộ nhóm */
export const setStaffGroups = (userId: string, staffGroups: StaffGroupCode[]) =>
  request<SetStaffGroupsResult>('PUT', `/admin/staff/${id(userId)}/groups`, { staff_groups: staffGroups })

/** GET /admin/staff/summary — API đề xuất, chưa có trong API_LIST v0.6 */
export const getStaffSummary = () => request<AdminStaffSummary>('GET', '/admin/staff/summary')

/** PUT /admin/staff/{user_id}/lock — API đề xuất; spec S-03 đã mô tả hành vi thu hồi task khi khoá */
export const setStaffLocked = (userId: string, locked: boolean, reason?: string) =>
  request<SetStaffLockResult>('PUT', `/admin/staff/${id(userId)}/lock`, { locked, reason })

/** GET /admin/staff-groups — API đề xuất: ma trận quyền + scope của 5 nhóm và Admin (identity.group_permission) */
export const listGroupPolicies = () => request<GroupPolicyList>('GET', '/admin/staff-groups')

/** PUT /admin/staff-groups/{group}/policy — API đề xuất; quyền mới có hiệu lực khi token được cấp lại */
export const saveGroupPolicy = (group: PolicyGroup, policy: GroupPolicyUpdate) =>
  request<GroupPolicy>('PUT', `/admin/staff-groups/${id(group)}/policy`, policy)

/** Task như backend trả (StaffTaskResponse): assignee_id + assignee_name phẳng, chưa có tiêu đề */
interface RawTask {
  task_id: string
  queue: AdminTask['queue']
  task_type: AdminTask['task_type']
  ref_type: string
  ref_id: number | string
  consignment_id?: string | null
  status: AdminTask['status']
  assignee_id: string | null
  assignee_name?: string | null
  claimed_at: string | null
  lease_expires_at: string | null
  sla_due_at: string | null
  created_at: string
  last_activity_at?: string | null
}

/** S04: đổi task backend sang dạng bảng Admin dùng (người giữ có tên, tiêu đề có mã task và hồ sơ) */
function toAdminTask(t: RawTask): AdminTask {
  const ref = t.consignment_id ?? `${t.ref_type} #${t.ref_id}`
  return {
    task_id: t.task_id,
    queue: t.queue,
    task_type: t.task_type,
    ref_type: t.ref_type,
    ref_id: String(t.ref_id),
    title: `${t.task_id} · ${ref}`,
    status: t.status,
    assignee: t.assignee_id ? { user_id: t.assignee_id, user_name: t.assignee_name || t.assignee_id } : null,
    claimed_at: t.claimed_at,
    lease_expires_at: t.lease_expires_at,
    sla_due_at: t.sla_due_at,
    created_at: t.created_at,
    last_activity_at: t.last_activity_at ?? null,
  }
}

/** GET /staff/tasks — Admin thấy toàn bộ task của hàng, FIFO. Không lọc trạng thái thì chỉ lấy task đang mở (scope=ALL) */
export const listTasks = async (params: AdminTaskParams): Promise<AdminTaskList> => {
  const query = params.status ? params : { ...params, scope: 'ALL' as const }
  const res = await request<{ data: RawTask[]; pagination: AdminTaskList['pagination'] }>('GET', `/staff/tasks${toQuery({ ...query })}`)
  return { ...res, data: res.data.map(toAdminTask) }
}

/** GET /staff/tasks/summary — Admin nhận đủ 5 hàng */
export const getQueueSummary = () => request<QueueSummaryResponse>('GET', '/staff/tasks/summary')

/** POST /admin/tasks/{task_id}/reassign — giao cho Staff thuộc đúng nhóm của hàng */
export const reassignTask = (taskId: string, assigneeId: string, reason: string) =>
  request<RawTask>('POST', `/admin/tasks/${id(taskId)}/reassign`, { assignee_id: assigneeId, reason }).then(toAdminTask)

/** POST /admin/tasks/{task_id}/revoke — thu hồi task IN_PROGRESS về hàng, bắt buộc lý do */
export const revokeTask = (taskId: string, reason: string) =>
  request<RawTask>('POST', `/admin/tasks/${id(taskId)}/revoke`, { reason }).then(toAdminTask)

/** GET /admin/audit-logs — mới nhất trước */
export const listAuditLogs = (params: AuditLogParams = {}) =>
  request<AuditLogList>('GET', `/admin/audit-logs${toQuery({ ...params })}`)
