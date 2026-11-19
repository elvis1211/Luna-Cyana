// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/adminStaffApi'
import * as mockApi from './mock-api/adminStaffMock'
import { USE_MOCK } from './config'
import type { AdminStaff, AdminStaffParams } from '../types/adminStaff'

export const adminStaffService: typeof realApi = USE_MOCK ? mockApi : realApi

/** Backend giới hạn size tối đa 100 cho GET /admin/staff (StaffGroupService.MAX_SIZE) */
export const STAFF_PAGE_SIZE = 100
/** Chặn vòng lặp vô hạn nếu pagination trả sai */
const MAX_PAGES = 20

/** Lấy toàn bộ nhân viên: gọi từng trang 100 dòng cho tới trang cuối */
export async function listAllStaff(params: Omit<AdminStaffParams, 'page' | 'size'> = {}): Promise<AdminStaff[]> {
  const rows: AdminStaff[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await adminStaffService.listStaff({ ...params, page, size: STAFF_PAGE_SIZE })
    rows.push(...res.data)
    const totalPages = res.pagination?.total_pages ?? 1
    if (page >= totalPages || res.data.length < STAFF_PAGE_SIZE) break
  }
  return rows
}
