// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
// Mock có đủ mọi số để xem trước giao diện; API thật trả null cho số chưa ghi nhận (docs/admin-dashboard-roadmap.md).
import * as realApi from './api/adminDashboardApi'
import * as mockApi from './mock-api/adminDashboardMock'
import { USE_MOCK } from './config'

export const adminDashboardService: typeof realApi = USE_MOCK ? mockApi : realApi
