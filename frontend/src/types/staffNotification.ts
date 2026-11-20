// Thông báo công việc của Staff (SCRUM-558): được giao task, sắp hết hạn giữ, bị thu hồi, hết hạn giữ
import type { Pagination } from './common'

export type StaffNotificationKind = 'TASK_ASSIGNED' | 'TASK_LEASE_EXPIRING' | 'TASK_REVOKED' | 'TASK_LEASE_EXPIRED'

export interface StaffNotification {
  notification_id: string
  kind: StaffNotificationKind
  title: string
  body: string
  link: string | null
  created_at: string
  read: boolean
}

export interface StaffNotificationList {
  data: StaffNotification[]
  pagination: Pagination
  unread_count: number
}
