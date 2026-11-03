// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem userService.ts).
import * as realApi from './api/addressApi'
import * as mockApi from './mock-api/addressMock'
import { USE_MOCK } from './config'

export const addressService: typeof realApi = USE_MOCK ? mockApi : realApi
