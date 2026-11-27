import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { request } from '../../services/api/httpClient'

export interface DirectReturnResult {
  payment_status: 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED'
  order_ids: string[]
}

/** Forward the original provider fields; only the authenticated server can verify and settle them. */
async function verifyDirectReturn(params: URLSearchParams): Promise<DirectReturnResult> {
  const fields: Record<string, string> = {}
  for (const [key, value] of params) {
    if (!key.startsWith('vnp_')) continue
    if (key in fields) throw new Error('Duplicate payment return field')
    fields[key] = value
  }
  const result = await request<DirectReturnResult>('POST', '/orders/vnpay/return', fields)
  if (!['PAID', 'PENDING', 'FAILED', 'REFUNDED'].includes(result.payment_status)
    || !Array.isArray(result.order_ids) || !result.order_ids.length || !result.order_ids.every((id) => typeof id === 'string')) {
    throw new Error('Unverified payment return')
  }
  return result
}

/** Direct-sale returns are verified before routing; auction checkouts keep their existing server status flow. */
export function VnpayReturnSwitch({ children }: { children: ReactNode }) {
  const { search } = useLocation()
  const navigate = useNavigate()
  const ref = new URLSearchParams(search).get('vnp_TxnRef') ?? ''
  const direct = ref.startsWith('DS') || ref.startsWith('DG')

  useEffect(() => {
    if (!direct) return
    let active = true
    verifyDirectReturn(new URLSearchParams(search))
      .then((result) => {
        if (!active) return
        const status = result.payment_status === 'PAID' ? 'confirmed' : result.payment_status === 'FAILED' ? 'fail' : result.payment_status === 'REFUNDED' ? 'refunded' : 'pending'
        navigate(`/buyer/don-mua-tren-san?vnpay=${status}`, { replace: true, state: { vnpayReturn: result } })
      })
      .catch(() => {
        if (active) navigate('/buyer/don-mua-tren-san?vnpay=unverified', { replace: true, state: null })
      })
    return () => { active = false }
  }, [direct, search, navigate])

  if (direct) return <p role="status" className="p-6 text-luna-body">Đang xác minh kết quả thanh toán với hệ thống. Vui lòng chờ, chưa thực hiện thanh toán lại.</p>
  return <>{children}</>
}
