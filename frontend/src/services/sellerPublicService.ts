// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/sellerPublicApi'
import * as mockApi from './mock-api/sellerPublicMock'
import { USE_MOCK } from './config'

export const sellerPublicService: typeof realApi = USE_MOCK ? mockApi : realApi
