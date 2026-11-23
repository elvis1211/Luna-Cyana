import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'

/**
 * VNPAY chuyển mọi giao dịch về cùng một VNPAY_RETURN_URL (/buyer/payment). Mã 'DS' (đơn Mua trên sàn) và 'DG' (giỏ nhiều người bán)
 * đi về trang đơn Mua trên sàn; còn lại (checkout lô đấu giá) giữ trang trạng thái checkout. Kết quả thật do IPN ghi nhận.
 */
export function VnpayReturnSwitch({ children }: { children: ReactNode }) {
  const ref = new URLSearchParams(window.location.search).get('vnp_TxnRef') ?? ''
  if (ref.startsWith('DS') || ref.startsWith('DG')) {
    const ok = new URLSearchParams(window.location.search).get('vnp_ResponseCode') === '00'
    return <Navigate to={`/buyer/don-mua-tren-san?vnpay=${ok ? 'ok' : 'fail'}`} replace />
  }
  return <>{children}</>
}
