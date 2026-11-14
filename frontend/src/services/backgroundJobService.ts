// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/backgroundJobApi'
import * as mockApi from './mock-api/backgroundJobMock'
import { USE_MOCK } from './config'

export const backgroundJobService: typeof realApi = USE_MOCK ? mockApi : realApi
