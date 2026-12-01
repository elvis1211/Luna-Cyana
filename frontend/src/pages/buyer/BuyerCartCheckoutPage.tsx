import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { PageHeader } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { CheckoutForm } from '../../components/buyer/checkout/CheckoutForm'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { getErrorMessage } from '../../services/apiError'
import { getSession, startCheckout } from '../../services/paymentService'
import type { CheckoutSession } from '../../types/payment'

/** Thanh toán các lô đã chọn trong Giỏ lô đấu giá (một phiên checkout chứa nhiều lô). */
export function BuyerCartCheckoutPage() {
  return (
    <BuyerLayout title="Thanh toán giỏ lô đấu giá">
      <CartCheckout />
    </BuyerLayout>
  )
}

function CartCheckout() {
  const navigate = useNavigate()
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const accept = useCallback((s: CheckoutSession | null) => {
    if (s && (s.status === 'pending' || s.status === 'paid')) { navigate('/buyer/payment', { replace: true }); return }
    setSession(s && s.status === 'ready' ? s : null)
  }, [navigate])

  useEffect(() => {
    let alive = true
    getSession()
      .then((s) => alive && accept(s))
      .catch((e) => alive && setError(getErrorMessage(e)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [accept])

  // Tạo lại phiên từ các lô đang chọn trong giỏ
  const restart = useCallback(async () => { accept(await startCheckout()) }, [accept])

  const header = (
    <PageHeader
      trail={['Tài khoản người mua', 'Giỏ lô đấu giá', 'Thanh toán']}
      title="Thanh toán giỏ lô đấu giá"
      text="Thanh toán phần còn lại của các lô đã chọn sau khi cấn trừ tiền cọc, giao chung một lần qua GHN."
      aside={<Link to="/buyer/cart" className={btnGhost}>Quay lại giỏ lô đấu giá</Link>}
    />
  )

  if (loading) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />

  if (!session) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="shopping_bag" title="Chưa có phiên thanh toán" text={error || 'Hãy chọn lô trong Giỏ lô đấu giá rồi bấm Thanh toán.'}>
          <Link to="/buyer/cart" className={btnPrimary}>Về giỏ lô đấu giá</Link>
        </EmptyBlock>
      </div>
    )
  }

  const lots = (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold text-luna-text">Lô thanh toán</h2>
        <span className="text-xs text-luna-body"><span className="luna-num text-luna-text">{session.items.length}</span> lô</span>
      </div>
      <ul className="flex max-h-80 flex-col gap-3 overflow-y-auto pr-1">
        {session.items.map((i) => (
          <li key={i.cart_product_id} className="flex items-center gap-3">
            <div className="size-12 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated"><FallbackImg src={i.image_url} categoryName="" alt="" /></div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-luna-text">{i.product_name}</p>
              <p className="luna-num text-xs text-luna-body">Lô #{i.lot_number || i.product_id}</p>
            </div>
            <span className="luna-num shrink-0 text-sm font-semibold text-luna-text">{money(i.line_total)}</span>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <div className="flex flex-col gap-6">
      {header}
      <CheckoutForm key={session.id} session={session} onRestart={restart} summaryTop={lots} subtotalLabel="Tổng giá gõ búa" />
    </div>
  )
}
