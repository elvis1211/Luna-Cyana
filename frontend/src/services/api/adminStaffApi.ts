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

/** GET /staff/tasks — Admin thấy toàn bộ task của hàng, FIFO */
export const listTasks = (params: AdminTaskParams) =>
  request<AdminTaskList>('GET', `/staff/tasks${toQuery({ ...params })}`)

/** GET /staff/tasks/summary — Admin nhận đủ 5 hàng */
export const getQueueSummary = () => request<QueueSummaryResponse>('GET', '/staff/tasks/summary')

/** POST /admin/tasks/{task_id}/reassign — giao cho Staff thuộc đúng nhóm của hàng */
export const reassignTask = (taskId: string, assigneeId: string, reason: string) =>
  request<AdminTask>('POST', `/admin/tasks/${id(taskId)}/reassign`, { assignee_id: assigneeId, reason })

/** POST /admin/tasks/{task_id}/revoke — thu hồi task IN_PROGRESS về hàng, bắt buộc lý do */
export const revokeTask = (taskId: string, reason: string) =>
  request<AdminTask>('POST', `/admin/tasks/${id(taskId)}/revoke`, { reason })

/** GET /admin/audit-logs — mới nhất trước */
export const listAuditLogs = (params: AuditLogParams = {}) =>
  request<AuditLogList>('GET', `/admin/audit-logs${toQuery({ ...params })}`)
