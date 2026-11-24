export class ApiError extends Error {
  status: number
  /** Mã lỗi nghiệp vụ trong body chuẩn {code, message, details}, vd. BUY_NOW_CONFIRM_REQUIRED */
  code: string | null

  constructor(status: number, message: string, code: string | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export const DEFAULT_MESSAGES: Record<number, string> = {
  0: 'Không kết nối được máy chủ. Vui lòng thử lại.',
  400: 'Dữ liệu không hợp lệ.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy.',
  409: 'Yêu cầu xung đột với dữ liệu hiện có.',
  429: 'Thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại.',
  500: 'Máy chủ gặp lỗi.',
}

export function defaultMessage(status: number): string {
  return DEFAULT_MESSAGES[status] ?? 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}

/** Mã lỗi nghiệp vụ v0.8 hiện câu tiếng Việt thay cho câu tiếng Anh của backend */
export const CODE_MESSAGES: Record<string, string> = {
  REPUTATION_RESTRICTED: 'Điểm uy tín của bạn đang ở mức hạn chế (dưới 50) nên chưa dùng được chức năng này. Xem chi tiết ở trang Điểm uy tín.',
  TASK_LIMIT_REACHED: 'Bạn đang giữ đủ 5 task. Hoàn thành hoặc trả bớt một task trước khi nhận thêm.',
}

/** Câu tiếng Anh cố định của backend (không có mã lỗi riêng) đổi sang tiếng Việt */
const TEXT_MESSAGES: Record<string, string> = {
  'Queue is empty': 'Hàng đợi đang trống, chưa có việc mới để nhận.',
  'GHN rejected the request. Check the shop, delivery address and parcel information':
    'GHN từ chối tạo vận đơn. Kiểm tra lại địa chỉ giao và thông tin kiện hàng rồi thử lại.',
  'GHN did not respond. Please try again later': 'GHN chưa phản hồi. Vui lòng thử lại sau.',
  'GHTK did not respond. Please try again later': 'GHTK chưa phản hồi. Vui lòng thử lại sau.',
  'VNPay is not configured': 'Cổng VNPay chưa sẵn sàng. Vui lòng chọn ví Nexus.',
  'productBranch is required': 'Chọn thương hiệu, hoặc chọn "Khác" nếu không có trong danh sách.',
  "productBranch must be one of the category brands or 'Khác'": 'Thương hiệu phải chọn trong danh sách của danh mục hoặc chọn "Khác".',
}

/** Lấy câu thông báo hiển thị cho người dùng từ một lỗi bất kỳ. */
export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return (err.code && CODE_MESSAGES[err.code]) || TEXT_MESSAGES[err.message] || err.message
  return 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}
