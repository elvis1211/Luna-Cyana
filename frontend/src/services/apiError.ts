export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export const DEFAULT_MESSAGES: Record<number, string> = {
  0: 'Cannot reach the server. Please try again.',
  400: 'Invalid input data.',
  401: 'Your session has expired. Please sign in again.',
  403: 'Access denied.',
  404: 'Not found.',
  409: 'This request conflicts with existing data.',
  429: 'Too many requests. Please wait a moment and try again.',
  500: 'Internal server error.',
}

export function defaultMessage(status: number): string {
  return DEFAULT_MESSAGES[status] ?? 'Something went wrong. Please try again.'
}

/** Lấy câu thông báo hiển thị cho người dùng từ một lỗi bất kỳ. */
export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  return 'Something went wrong. Please try again.'
}
