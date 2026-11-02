// Gọi API thật — Endpoint: /api/v1/admin/dashboard
import type { AdminDashboard, DashboardPeriod } from '../../types/adminDashboard'
import { request, toQuery } from './httpClient'

export const getAdminDashboard = (period: DashboardPeriod) =>
  request<AdminDashboard>('GET', `/admin/dashboard${toQuery({ period })}`)
