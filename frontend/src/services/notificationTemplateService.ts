// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem authService.ts).
import * as realApi from './api/notificationTemplateApi'
import * as mockApi from './mock-api/notificationTemplateMock'
import { USE_MOCK } from './config'

export const notificationTemplateService: typeof realApi = USE_MOCK ? mockApi : realApi
