// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API.
// Component/page chỉ import `liveAuctionService`, không import trực tiếp api/ hay mock-api/.
// Khai báo kiểu `typeof realApi` để TypeScript báo lỗi nếu Mock lệch chữ ký so với API thật.
import * as realApi from './api/liveAuctionApi'
import * as mockApi from './mock-api/liveAuctionMock'
import { USE_MOCK } from './config'

export const liveAuctionService: typeof realApi = USE_MOCK ? mockApi : realApi
