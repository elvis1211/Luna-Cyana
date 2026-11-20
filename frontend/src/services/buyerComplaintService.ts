// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/buyerComplaintApi'
import * as mockApi from './mock-api/buyerComplaintMock'
import { USE_MOCK } from './config'

export const buyerComplaintService: Pick<typeof realApi, 'createComplaint' | 'listMyComplaints'> = USE_MOCK ? mockApi : realApi
