// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API.
// Component/page chỉ import `bidService`, không import trực tiếp api/ hay mock-api/.
// Khai báo kiểu `typeof realApi` để TypeScript báo lỗi nếu Mock lệch chữ ký so với API thật.
import * as realApi from './api/bidApi'
import * as mockApi from './mock-api/bidMock'
import { USE_MOCK } from './config'

export const bidService: typeof realApi = USE_MOCK ? mockApi : realApi
