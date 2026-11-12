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

/** Lấy câu thông báo hiển thị cho người dùng từ một lỗi bất kỳ. */
export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}
