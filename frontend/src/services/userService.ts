// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/userApi'
import * as mockApi from './mock-api/userMock'
import { USE_MOCK } from './config'

export const userService: typeof realApi = USE_MOCK ? mockApi : realApi
