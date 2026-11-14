// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/inventoryAdjustmentApi'
import * as mockApi from './mock-api/inventoryAdjustmentMock'
import { USE_MOCK } from './config'

export const inventoryAdjustmentService: typeof realApi = USE_MOCK ? mockApi : realApi
