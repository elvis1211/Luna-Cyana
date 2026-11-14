// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/interventionApi'
import * as mockApi from './mock-api/interventionMock'
import { USE_MOCK } from './config'

export const interventionService: typeof realApi = USE_MOCK ? mockApi : realApi
