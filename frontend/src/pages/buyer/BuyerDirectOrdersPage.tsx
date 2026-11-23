import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader } from '../../components/buyer/BuyerUi'
import { btnPrimary } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { DirectOrderList } from '../../components/orders/DirectOrderList'
import { DirectOrderView } from '../../components/orders/DirectOrderView'
import { orderService } from '../../services/orderService'
import { buyerDirectOrderHref } from '../../utils/directOrderPaths'


/** Đơn Mua trên sàn của Buyer: danh sách (không có :orderId) hoặc chi tiết kèm vòng đời đơn. */
export function BuyerDirectOrdersPage() {
  const { orderId } = useParams()
  const [params] = useSearchParams()
  const vnpay = params.get('vnpay')
  return (
    <BuyerLayout title="Đơn Mua trên sàn">
      {vnpay === 'ok' && <Banner tone="ok" icon="task_alt">VNPAY đã nhận thanh toán. Trạng thái đơn cập nhật sau vài giây; người bán sẽ xác nhận trong 1 giờ.</Banner>}
      {vnpay === 'fail' && <Banner tone="alert" icon="error">Thanh toán VNPAY chưa thành công. Bạn có thể thanh toán lại trong thời gian giữ hàng.</Banner>}
      <PageHeader trail={['Tài khoản', 'Đơn Mua trên sàn']} title={orderId ? 'Chi tiết đơn Mua trên sàn' : 'Đơn Mua trên sàn'}
        text="Mỗi người bán là một đơn riêng: xác nhận, giao hàng, huỷ và trả hàng độc lập." />
      {orderId ? <Detail key={orderId} orderId={orderId} /> : (
        <DirectOrderList role="BUYER" detailHref={buyerDirectOrderHref} emptyAction={{ to: '/buyer/mua-tren-san', label: 'Mua trên sàn' }} />
      )}
    </BuyerLayout>
  )
}

function Detail({ orderId }: { orderId: string }) {
  const [tick, setTick] = useState(0)
  const res = useAsync(() => orderService.get(orderId), `${orderId}-${tick}`)
  if (res.loading && !res.data) return <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!res.data) {
    return (
      <EmptyBlock icon="search_off" title="Không tìm thấy đơn" text={res.error || 'Đơn không tồn tại hoặc không thuộc tài khoản của bạn.'}>
        <Link to="/buyer/don-mua-tren-san" className={btnPrimary}>Về danh sách đơn</Link>
      </EmptyBlock>
    )
  }
  return <DirectOrderView order={res.data} role="BUYER" onChanged={() => setTick((t) => t + 1)} />
}
