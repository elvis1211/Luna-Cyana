// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API.
// Component/page chỉ import `autoBidService`, không import trực tiếp api/ hay mock-api/.
import * as realApi from './api/autoBidApi'
import * as mockApi from './mock-api/autoBidMock'
import { USE_MOCK } from './config'

export const autoBidService: typeof realApi = USE_MOCK ? mockApi : realApi
