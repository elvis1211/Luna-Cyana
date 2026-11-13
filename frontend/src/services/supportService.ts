// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/supportApi'
import * as mockApi from './mock-api/supportMock'
import { USE_MOCK } from './config'

export const supportService: typeof realApi = USE_MOCK ? mockApi : realApi
