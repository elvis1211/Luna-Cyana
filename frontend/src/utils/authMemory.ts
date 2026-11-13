// Ghi nhớ nhỏ phía trình duyệt cho màn đăng nhập. localStorage có thể bị chặn (chế độ riêng tư) nên mọi thao tác đều bọc try/catch.

const REMEMBER_EMAIL = 'lc.rememberEmail'
const CONSOLE_EMAIL = 'lc.consoleEmail'

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function write(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    /* bỏ qua: chỉ là tiện ích */
  }
}

/** Email khách hàng chọn "Ghi nhớ email đăng nhập". */
export const rememberedEmail = () => read(REMEMBER_EMAIL)
export const setRememberedEmail = (email: string | null) => write(REMEMBER_EMAIL, email)

/**
 * Email của phiên Staff/Admin gần nhất. Đặt khi đăng nhập console, xoá khi bấm Đăng xuất.
 * Còn giá trị mà không còn phiên => phiên đã hết hạn (không phải người lạ chưa từng đăng nhập).
 */
export const consoleSessionEmail = () => read(CONSOLE_EMAIL)
export const setConsoleSessionEmail = (email: string | null) => write(CONSOLE_EMAIL, email)
