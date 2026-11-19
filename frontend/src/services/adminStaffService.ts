// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/adminStaffApi'
import * as mockApi from './mock-api/adminStaffMock'
import { USE_MOCK } from './config'
import type { AdminStaff, AdminStaffParams } from '../types/adminStaff'

export const adminStaffService: typeof realApi = USE_MOCK ? mockApi : realApi

/** Backend giới hạn size tối đa 100 cho GET /admin/staff (StaffGroupService.MAX_SIZE) */
export const STAFF_PAGE_SIZE = 100

/** Lấy toàn bộ nhân viên: gọi từng trang 100 dòng cho tới trang cuối */
export async function listAllStaff(params: Omit<AdminStaffParams, 'page' | 'size'> = {}): Promise<AdminStaff[]> {
  const rows: AdminStaff[] = []
  for (let page = 1; ; page++) {
    const res = await adminStaffService.listStaff({ ...params, page, size: STAFF_PAGE_SIZE })
    const { total_pages: totalPages, page: currentPage } = res.pagination
    if (!Number.isSafeInteger(totalPages) || totalPages < 0 || currentPage !== page) {
      throw new Error('Thông tin phân trang nhân viên không hợp lệ. Vui lòng tải lại.')
    }
    rows.push(...res.data)
    if (page >= totalPages) break
    if (res.data.length === 0) {
      throw new Error('Danh sách nhân viên chưa tải đủ. Vui lòng tải lại.')
    }
  }
  return rows
}
