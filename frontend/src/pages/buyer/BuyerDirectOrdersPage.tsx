import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader } from '../../components/buyer/BuyerUi'
import { btnPrimary } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { DirectOrderList } from '../../components/orders/DirectOrderList'
import { DirectOrderView } from '../../components/orders/DirectOrderView'
import { orderService } from '../../services/orderService'
import type { DirectReturnResult } from '../../components/layout/VnpayReturnSwitch'
import { buyerDirectOrderHref } from '../../utils/directOrderPaths'


/** Đơn Mua trên sàn của Buyer: danh sách (không có :orderId) hoặc chi tiết kèm vòng đời đơn. */
export function BuyerDirectOrdersPage() {
  const { orderId } = useParams()
  const [params] = useSearchParams()
  const vnpay = params.get('vnpay')
  const location = useLocation()
  // A URL flag alone is never payment evidence. This state comes from the authenticated return verification.
  const verified = (location.state as { vnpayReturn?: DirectReturnResult } | null)?.vnpayReturn
  const confirmedStatus = verified?.order_ids?.length ? verified.payment_status : null
  const waitingReturn = !!vnpay && (confirmedStatus == null || confirmedStatus === 'PENDING')
  return (
    <BuyerLayout title="Đơn Mua trên sàn">
      {vnpay && confirmedStatus === 'PAID' && <Banner tone="ok" icon="task_alt">Hệ thống đã xác nhận thanh toán VNPAY cho {verified!.order_ids.join(', ')}. Xem trạng thái xử lý của từng đơn bên dưới.</Banner>}
      {vnpay && confirmedStatus === 'FAILED' && <Banner tone="alert" icon="error">Hệ thống xác nhận giao dịch VNPAY không thành công. Kiểm tra trạng thái đơn trước khi thực hiện thao tác tiếp theo.</Banner>}
      {vnpay && confirmedStatus === 'REFUNDED' && <Banner tone="info" icon="info">Hệ thống ghi nhận giao dịch đã hoàn tiền. Xem chi tiết đơn để đối chiếu.</Banner>}
      {waitingReturn && <Banner tone="info" icon="sync">{confirmedStatus === 'PENDING' ? 'Giao dịch đang chờ hệ thống xác nhận.' : 'Kết quả trả về chưa được xác minh.'} Trạng thái đơn bên dưới được tải từ hệ thống. Vui lòng chờ hoặc làm mới, chưa thanh toán lại khi chưa rõ kết quả.</Banner>}
      <PageHeader trail={['Tài khoản', 'Đơn Mua trên sàn']} title={orderId ? 'Chi tiết đơn Mua trên sàn' : 'Đơn Mua trên sàn'}
        text="Mỗi người bán là một đơn riêng: xác nhận, giao hàng, huỷ và trả hàng độc lập." />
      {orderId ? <Detail key={orderId} orderId={orderId} /> : (
        <DirectOrderList pollPendingReturn={waitingReturn} role="BUYER" detailHref={buyerDirectOrderHref} emptyAction={{ to: '/buyer/mua-tren-san', label: 'Mua trên sàn' }} />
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
