// Đường dẫn khu Admin
import type { StaffGroupCode } from '../types/user'

export const ADMIN_PATHS = {
  dashboard: '/admin/dashboard',
  business: '/admin/business',
  staff: '/admin/staff',
  permissions: '/admin/permissions',
  createStaff: '/admin/staff/new',
  tasks: '/admin/tasks',
  auditLogs: '/admin/audit-logs',
  interventions: '/admin/interventions',
  webhooks: '/admin/webhooks',
  jobs: '/admin/jobs',
  feeTiers: '/admin/fee-tiers',
  templates: '/admin/notification-templates',
  winnerPayments: '/admin/winner-payments',
  reputation: '/admin/reputation',
} as const

export const adminTasksPath = (queue: StaffGroupCode) => `${ADMIN_PATHS.tasks}?queue=${queue}`
