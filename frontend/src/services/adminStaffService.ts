// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/adminStaffApi'
import * as mockApi from './mock-api/adminStaffMock'
import { USE_MOCK } from './config'

export const adminStaffService: typeof realApi = USE_MOCK ? mockApi : realApi
