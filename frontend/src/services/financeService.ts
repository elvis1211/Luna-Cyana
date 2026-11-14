// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/financeApi'
import * as mockApi from './mock-api/financeMock'
import { USE_MOCK } from './config'

export const financeService: typeof realApi = USE_MOCK ? mockApi : realApi
