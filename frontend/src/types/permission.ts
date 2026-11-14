// Ma trận quyền của 5 nhóm Staff + Admin (RBAC 3 lớp: Role → Nhóm Staff → Permission + Scope).
// Bảng identity.group_permission có trong V23 (S-01); API đọc / sửa dưới đây là đề xuất, chưa có trong API_LIST v0.6.
import type { StaffGroupCode } from './user'

export type PolicyGroup = StaffGroupCode | 'ADMIN'
export type PermissionScope = 'ASSIGNED' | 'ALL'
/** Kho áp dụng (BR-INV-01): Kho Bày Bán / Kho Ký Gửi */
export type WarehouseScope = 'ALL' | 'DIRECT_SALE' | 'CONSIGNMENT'

export interface GroupPolicy {
  group_code: PolicyGroup
  member_count: number
  active_count: number
  /** Mã permission đang bật cho nhóm */
  permissions: string[]
  scope: PermissionScope
  warehouse: WarehouseScope
  /** Số task giữ cùng lúc tối đa mỗi nhân viên; null = không giới hạn (mặc định của spec) */
  max_concurrent_tasks: number | null
  updated_at: string
}

export interface GroupPolicyList {
  groups: GroupPolicy[]
}

export type GroupPolicyUpdate = Pick<GroupPolicy, 'permissions' | 'scope' | 'warehouse' | 'max_concurrent_tasks'>
