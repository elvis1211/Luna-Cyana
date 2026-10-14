// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API.
// Component/page chỉ import `authService`, không import trực tiếp api/ hay mock-api/.
// Khai báo kiểu `typeof realApi` để TypeScript báo lỗi nếu Mock lệch chữ ký so với API thật.
import * as realApi from './api/authApi'
import * as mockApi from './mock-api/authMock'
import { USE_MOCK } from './config'

export const authService: typeof realApi = USE_MOCK ? mockApi : realApi
