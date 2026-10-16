// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API.
// Component/page chỉ import `sellerAuctionService`, không import trực tiếp api/ hay mock-api/.
// Khai báo kiểu `typeof realApi` để TypeScript báo lỗi nếu Mock lệch chữ ký so với API thật.
import * as realApi from './api/sellerAuctionApi'
import * as mockApi from './mock-api/sellerAuctionMock'
import { USE_MOCK } from './config'

export const sellerAuctionService: typeof realApi = USE_MOCK ? mockApi : realApi
