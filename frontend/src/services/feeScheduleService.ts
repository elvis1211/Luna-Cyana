// Biểu phí ký gửi v0.8. Chỉ có API thật (Mock API cũ theo mô hình % đã bỏ).
import * as realApi from './api/feeScheduleApi'

export const feeScheduleService: typeof realApi = realApi
