import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { PageHeader } from '../../components/buyer/BuyerUi'
import { btnPrimary } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { DirectOrderList } from '../../components/orders/DirectOrderList'
import { DirectOrderView } from '../../components/orders/DirectOrderView'
import { orderService } from '../../services/orderService'
import { sellerDirectOrderHref } from '../../utils/directOrderPaths'


/**
 * Đơn Mua trên sàn của Seller (v0.8 mục 4.3): xác nhận trong 1 giờ (quá hạn tự xác nhận), tạo vận đơn GHN trong 48 giờ,
 * huỷ trong 24 giờ đầu không bị trừ điểm, trả lời yêu cầu huỷ của Buyer.
 */
export function SellerDirectOrdersPage() {
  const { orderId } = useParams()
  return (
    <SellerLayout title="Đơn Mua trên sàn">
      <PageHeader trail={['Bán hàng', 'Đơn Mua trên sàn']} title={orderId ? 'Chi tiết đơn Mua trên sàn' : 'Đơn Mua trên sàn'}
        text="Xác nhận trong 1 giờ, tạo vận đơn GHN trong 48 giờ kể từ lúc khách đặt." />
      {orderId ? <Detail key={orderId} orderId={orderId} /> : (
        <DirectOrderList role="SELLER" detailHref={sellerDirectOrderHref} emptyAction={{ to: '/seller/inventory', label: 'Về kho hàng' }} />
      )}
    </SellerLayout>
  )
}

function Detail({ orderId }: { orderId: string }) {
  const [tick, setTick] = useState(0)
  const res = useAsync(() => orderService.sellerGet(orderId), `${orderId}-${tick}`)
  if (res.loading && !res.data) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!res.data) {
    return (
      <EmptyBlock icon="search_off" title="Không tìm thấy đơn" text={res.error || 'Đơn không tồn tại hoặc không phải đơn của bạn.'}>
        <Link to="/seller/don-mua-tren-san" className={btnPrimary}>Về danh sách đơn</Link>
      </EmptyBlock>
    )
  }
  return <DirectOrderView order={res.data} role="SELLER" onChanged={() => setTick((t) => t + 1)} />
}
