import heroMoon from '../../assets/luna/hero-moon.jpg'
import bloodMoon from '../../assets/luna/auth-moon-blood.jpg'
import { ApiError, getErrorMessage } from '../../services/apiError'

/** Hai cổng đăng nhập: khách hàng (Buyer/Seller) và nội bộ (Staff/Admin). */
export type AuthPortal = 'customer' | 'internal'
/** Trăng bạc: trạng thái bình thường. Trăng máu: lỗi xác thực / bị khoá / sai phân vùng. */
export type MoonTone = 'silver' | 'blood'

export const MOON_IMG: Record<MoonTone, string> = { silver: heroMoon, blood: bloodMoon }

export const PORTAL_ASIDE: Record<AuthPortal, { title: string; body: string; points: string[] }> = {
  customer: {
    title: 'Mỗi phiên đấu giá là một cơ hội',
    body: 'Đăng nhập để mua ngay hoặc tham gia đấu giá những món đồ đã được kiểm duyệt.',
    points: ['Sản phẩm qua kiểm duyệt', 'Đấu giá minh bạch', 'Đổi trả trong 7 ngày'],
  },
  internal: {
    title: 'Cổng vận hành Luna Cyana',
    body: 'Dành cho nhân viên và quản trị viên. Mọi thao tác đều được ghi nhận nhật ký.',
    points: ['Kiểm duyệt & Đấu giá', 'Vận hành kho & CSKH', 'Tài chính & Quản trị'],
  },
}

export const CUSTOMER_LOGIN = '/login'
export const INTERNAL_LOGIN = '/noi-bo/dang-nhap'
export const INTERNAL_FORGOT = '/noi-bo/quen-mat-khau'

/** Cùng quy tắc với PASSWORD_RE (utils/constants) và backend. */
export const PASSWORD_RULES: { label: string; ok: (p: string) => boolean }[] = [
  { label: 'Tối thiểu 8 ký tự', ok: (p) => p.length >= 8 },
  { label: 'Có chữ hoa (A-Z) và chữ thường (a-z)', ok: (p) => /[A-Z]/.test(p) && /[a-z]/.test(p) },
  { label: 'Có ít nhất 1 chữ số (0-9)', ok: (p) => /\d/.test(p) },
  { label: 'Có ký tự đặc biệt (!@#$…)', ok: (p) => /[^A-Za-z0-9]/.test(p) },
]

export type LoginFailKind = 'credentials' | 'locked' | 'unverified' | 'throttled' | 'other'

/** Phân loại lỗi POST /auth/login (401 sai thông tin, 403 khoá/chưa xác thực, 429 thử sai quá nhiều). */
export function classifyLoginError(err: unknown): { kind: LoginFailKind; message: string } {
  if (err instanceof ApiError) {
    if (err.status === 401) return { kind: 'credentials', message: 'Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.' }
    if (err.status === 403 && /locked/i.test(err.message))
      return { kind: 'locked', message: 'Tài khoản đã bị khoá hoặc bị thu hồi quyền truy cập.' }
    if (err.status === 403)
      return { kind: 'unverified', message: 'Email chưa được xác thực. Nhập mã OTP đã gửi tới email để kích hoạt tài khoản.' }
    if (err.status === 429) return { kind: 'throttled', message: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.' }
  }
  return { kind: 'other', message: getErrorMessage(err) }
}

const SERVER_TEXT: [RegExp, string][] = [
  [/invalid or expired otp/i, 'Mã không đúng hoặc đã hết hiệu lực.'],
  [/too many failed attempts/i, 'Bạn đã nhập sai mã quá nhiều lần. Hãy yêu cầu mã mới.'],
  [/24-hour limit/i, 'Bạn đã yêu cầu quá nhiều mã trong 24 giờ. Vui lòng thử lại vào ngày mai.'],
  [/please wait (\d+)s/i, 'Vui lòng đợi $1 giây trước khi yêu cầu mã mới.'],
  [/too many requests/i, 'Thao tác quá nhanh. Vui lòng thử lại sau ít phút.'],
  [/account not found/i, 'Không tìm thấy tài khoản với email này.'],
  [/account already verified/i, 'Tài khoản này đã được xác thực.'],
  [/email already exists/i, 'Email này đã được đăng ký.'],
  [/username already exists/i, 'Tên đăng nhập đã có người dùng.'],
  [/passwords do not match/i, 'Mật khẩu nhập lại không khớp.'],
  [/password is too long/i, 'Mật khẩu quá dài (tối đa 72 byte).'],
  [/use forgot-password/i, 'Tài khoản đã kích hoạt. Hãy dùng chức năng Quên mật khẩu để nhận mã.'],
]

/** Câu thông báo tiếng Việt cho lỗi từ các API /auth (backend trả tiếng Anh). */
export function authErrorText(err: unknown): string {
  const raw = getErrorMessage(err)
  for (const [re, vi] of SERVER_TEXT) {
    const m = re.exec(raw)
    if (m) return vi.replace('$1', m[1] ?? '')
  }
  return raw
}

/** Số giây chờ trong lỗi "Please wait 42s before requesting a new code" (nếu có). */
export function waitSecondsOf(err: unknown): number | null {
  const m = /please wait (\d+)s/i.exec(getErrorMessage(err))
  return m ? Number(m[1]) : null
}

export const isInvalidOtp = (err: unknown) => err instanceof ApiError && err.status === 400 && /otp/i.test(err.message)
export const isAlreadyVerified = (err: unknown) => /already verified/i.test(getErrorMessage(err))
