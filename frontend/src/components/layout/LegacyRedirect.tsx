import { Navigate, useLocation } from 'react-router-dom'

/**
 * Chuyển đường dẫn cũ sang đường dẫn mới, giữ phần còn lại của path và query.
 * Dùng khi đổi tên kênh "Mua ngay" (giá cố định) thành "Mua trên sàn" (Đặc tả v0.8, mục 4).
 */
export function LegacyRedirect({ from, to }: { from: string; to: string }) {
  const { pathname, search, hash } = useLocation()
  const rest = pathname.startsWith(from) ? pathname.slice(from.length) : ''
  return <Navigate to={`${to}${rest}${search}${hash}`} replace />
}
