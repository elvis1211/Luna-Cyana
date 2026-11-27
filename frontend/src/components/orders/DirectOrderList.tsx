import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pager } from '../buyer/BuyerUi'
import { btnPrimary } from '../buyer/buyerStyles'
import { EmptyBlock } from '../guest/LunaUi'
import { money } from '../guest/lunaFormat'
import { useAsync } from '../guest/useAsync'
import { Icon } from '../common/Icon'
import { OrderStatusPills } from './orderStatus'
import { useAuth } from '../../state/authStore'
import { orderService } from '../../services/orderService'

const SIZE = 10
const TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'PENDING_CONFIRMATION', label: 'Chờ xác nhận' },
  { key: 'CONFIRMED', label: 'Đã xác nhận' },
  { key: 'SHIPPING', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Đã giao' },
  { key: 'RETURN_REQUESTED', label: 'Trả hàng' },
  { key: 'CANCELLED', label: 'Đã huỷ' },
]

/**
 * Danh sách đơn Mua trên sàn (source_type DIRECT_SALE) của Buyer hoặc Seller. GET /orders và /seller/orders trả mọi loại đơn,
 * nên lọc theo nguồn ở phía giao diện.
 */
export function DirectOrderList({ role, detailHref, emptyAction, pollPendingReturn = false }: { pollPendingReturn?: boolean; role: 'BUYER' | 'SELLER'; detailHref: (orderId: string) => string; emptyAction: { to: string; label: string } }) {
  const { user, loading: authLoading } = useAuth()
  const [refresh, setRefresh] = useState(0)
  const userId = user?.user_id
  useEffect(() => {
    if (!pollPendingReturn || role !== 'BUYER' || authLoading || !userId) return
    let polls = 0
    const timer = window.setInterval(() => {
      setRefresh((tick) => tick + 1)
      if (++polls >= 12) window.clearInterval(timer)
    }, 3000)
    return () => window.clearInterval(timer)
  }, [pollPendingReturn, role, authLoading, userId])
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const res = useAsync(async () => {
    const load = role === 'BUYER' ? orderService.list : orderService.sellerList
    const r = await load({ status: status || undefined, page: 1, size: 100 })
    return r.items.filter((o) => o.source_type === 'DIRECT_SALE')
  }, `${role}-${status}-${refresh}`)
  const rows = res.data ?? []
  const shown = rows.slice((page - 1) * SIZE, page * SIZE)

  return (
    <div className="flex flex-col gap-4">
      {pollPendingReturn && <button type="button" disabled={res.loading || authLoading || !userId} onClick={() => setRefresh((tick) => tick + 1)} className="self-start text-sm text-luna-primary underline disabled:opacity-50">Làm mới trạng thái đơn</button>}
      <div role="tablist" aria-label="Lọc theo trạng thái" className="flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={status === t.key} onClick={() => { setStatus(t.key); setPage(1) }}
            className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${status === t.key ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {res.loading && <div className="h-40 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />}
      {!res.loading && res.error && <p role="alert" className="text-sm text-luna-danger">{res.error}</p>}
      {!res.loading && !res.error && rows.length === 0 && (
        <EmptyBlock icon="receipt_long" title="Chưa có đơn Mua trên sàn" text={role === 'BUYER' ? 'Đơn bạn đặt mua giá cố định sẽ hiện ở đây.' : 'Đơn khách đặt mua sản phẩm của bạn sẽ hiện ở đây.'}>
          <Link to={emptyAction.to} className={btnPrimary}>{emptyAction.label}</Link>
        </EmptyBlock>
      )}
      <ul className="flex flex-col gap-3">
        {shown.map((o) => (
          <li key={o.order_id}>
            <Link to={detailHref(o.order_id)} className="flex flex-wrap items-center justify-between gap-3 rounded-luna border border-luna-line bg-luna-elevated/50 p-4 transition-colors hover:border-luna-primary/50">
              <span className="min-w-0">
                <span className="luna-num block text-xs text-luna-body">{o.order_id} · {new Date(o.order_time).toLocaleString('vi-VN')}</span>
                <span className="block truncate font-semibold text-luna-text">
                  {o.items[0]?.product_name ?? '—'}{o.items.length > 1 ? ` và ${o.items.length - 1} sản phẩm khác` : ''}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <OrderStatusPills order={o} />
                <span className="luna-num font-semibold text-luna-primary">{money(o.total_amount ?? o.subtotal_amount)}</span>
                <Icon name="chevron_right" className="text-lg text-luna-body" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > SIZE && (
        <Pager page={page} totalPages={Math.ceil(rows.length / SIZE)} total={rows.length} shown={shown.length} size={SIZE} unit="đơn" onChange={setPage} />
      )}
    </div>
  )
}
