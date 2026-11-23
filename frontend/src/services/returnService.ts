// Return / Support v0.8. Chỉ có API thật (luồng hoàn tiền / bồi thường), không có Mock API.
// Component/page chỉ import `returnService`, không import trực tiếp api/.
import * as realApi from './api/returnApi'

export const returnService: typeof realApi = realApi
