// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/sellerProductApi'
import * as mockApi from './mock-api/sellerProductMock'
import { USE_MOCK } from './config'

export const sellerProductService: typeof realApi = USE_MOCK ? mockApi : realApi
