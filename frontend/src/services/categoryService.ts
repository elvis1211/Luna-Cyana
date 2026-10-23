// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API (xem productService.ts).
import * as realApi from './api/categoryApi'
import * as mockApi from './mock-api/categoryMock'
import { USE_MOCK } from './config'

export const categoryService: typeof realApi = USE_MOCK ? mockApi : realApi
