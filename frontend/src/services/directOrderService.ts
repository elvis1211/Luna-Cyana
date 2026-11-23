// Mua trên sàn và giỏ nhiều Seller (v0.8). Luồng tiền thật (VNPAY / giữ hàng) nên chỉ gọi API thật, không có Mock API.
// Component/page chỉ import `directOrderService`, không import trực tiếp api/.
import * as realApi from './api/directOrderApi'

export const directOrderService: typeof realApi = realApi
