// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/feeScheduleApi'
import * as mockApi from './mock-api/feeScheduleMock'
import { USE_MOCK } from './config'

export const feeScheduleService: typeof realApi = USE_MOCK ? mockApi : realApi
