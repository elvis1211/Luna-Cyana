import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { PageHeader } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { loadOrders, orderHref } from '../../components/buyer/orders/orderData'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'

const STEPS = [
  { icon: 'send', title: 'Đã gửi' },
  { icon: 'saved_search', title: 'Đang xem xét' },
  { icon: 'gavel', title: 'Phê duyệt / từ chối' },
  { icon: 'local_shipping', title: 'Gửi trả hàng' },
  { icon: 'account_balance', title: 'Đã hoàn tiền' },
]

/**
 * Yêu cầu trả hàng (mục sidebar; thiết kế Chi_tiết_trả_hàng.html cho từng yêu cầu).
 * Backend CHƯA có API trả hàng nên chưa có yêu cầu nào để hiển thị; trang giới thiệu quy trình và các đơn đủ điều kiện.
 */
export function BuyerReturnsPage() {
  return (
    <BuyerLayout title="Yêu cầu trả hàng">
      <Returns />
    </BuyerLayout>
  )
}

function Returns() {
  const orders = useAsync(() => loadOrders(), 'orders')
  const paid = (orders.data ?? []).filter((o) => o.state === 'PAID')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader trail={['Tài khoản người mua', 'Giao dịch bổ sung']} title="Yêu cầu trả hàng" text="Theo dõi các yêu cầu trả hàng & hoàn tiền của bạn." />

      <EmptyBlock icon="assignment_return" title="Chưa có yêu cầu trả hàng nào" text="Chức năng gửi và theo dõi yêu cầu trả hàng trực tuyến đang được hoàn thiện. Khi có, tiến trình xử lý từng yêu cầu sẽ hiển thị tại đây.">
        <Link to="/buyer/orders" className={btnPrimary}><Icon name="inventory_2" className="text-base" />Xem Đơn mua</Link>
        <Link to="/huong-dan" className={btnGhost}>Liên hệ hỗ trợ</Link>
      </EmptyBlock>

      <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-luna-text">Quy trình xử lý một yêu cầu</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex items-center gap-3 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3 sm:flex-col sm:text-center">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-luna-primary"><Icon name={s.icon} className="text-xl" /></span>
              <span className="text-sm text-luna-text"><span className="luna-num text-luna-body">{i + 1}. </span>{s.title}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-luna-body">Yêu cầu được nhận trong 7 ngày sau khi giao hàng, cho các lý do: giao sai hàng, sai mô tả đáng kể, hư hỏng khi vận chuyển, thiếu phụ kiện.</p>
      </section>

      {paid.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-luna-text">Đơn đã thanh toán</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {paid.map((o) => (
              <li key={o.bid.bid_id} className="flex items-center gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-4">
                <div className="size-16 shrink-0 overflow-hidden rounded-luna-sm bg-luna-card"><FallbackImg src={o.bid.image_url} categoryName="" alt="" /></div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 text-sm font-semibold text-luna-text">{o.bid.product_name}</p>
                  <p className="luna-num text-xs text-luna-body">#{o.bid.auction_id} · {money(o.price)}</p>
                </div>
                <Link to={`${orderHref(o.bid.auction_id)}/tra-hang`} className={`${btnGhost} !px-3 !py-1.5`}>Trả hàng</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
