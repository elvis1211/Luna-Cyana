// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/winnerMonitorApi'
import * as mockApi from './mock-api/winnerMonitorMock'
import { USE_MOCK } from './config'

export const winnerMonitorService: typeof realApi = USE_MOCK ? mockApi : realApi
