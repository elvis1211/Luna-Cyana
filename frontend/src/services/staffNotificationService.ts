// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/staffNotificationApi'
import * as mockApi from './mock-api/staffNotificationMock'
import { USE_MOCK } from './config'

export const staffNotificationService: typeof realApi = USE_MOCK ? mockApi : realApi
