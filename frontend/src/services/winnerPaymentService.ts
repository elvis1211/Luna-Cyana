// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/winnerPaymentApi'
import * as mockApi from './mock-api/winnerPaymentMock'
import { USE_MOCK } from './config'

export const winnerPaymentService: typeof realApi = USE_MOCK ? mockApi : realApi
