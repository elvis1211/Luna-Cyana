// Lớp điều phối: chọn API thật hoặc Mock API theo VITE_USE_MOCK_API.
// Component/page chỉ import `auctionRoomService`, không import trực tiếp api/ hay mock-api/.
import * as realApi from './api/auctionRoomApi'
import * as mockApi from './mock-api/auctionRoomMock'
import { USE_MOCK } from './config'

export const auctionRoomService: typeof realApi = USE_MOCK ? mockApi : realApi
