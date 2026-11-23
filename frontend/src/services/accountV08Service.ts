// Tài khoản theo đặc tả v0.8 (điểm uy tín, không tái đấu giá). Chỉ có API thật, không có Mock API.
import * as realApi from './api/accountV08Api'

export const accountV08Service: typeof realApi = realApi
