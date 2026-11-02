// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/staffAuctionApi'
import * as mockApi from './mock-api/staffAuctionMock'
import { USE_MOCK } from './config'

export const staffAuctionService: typeof realApi = USE_MOCK ? mockApi : realApi
