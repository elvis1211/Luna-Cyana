import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader, Pill, Select, StatTile } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, relativeDay } from '../../components/buyer/buyerStyles'
import { ORDER_STATE, loadOrders, orderHref, payHref } from '../../components/buyer/orders/orderData'
import type { Order, OrderState } from '../../components/buyer/orders/orderData'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { hmsLeft, money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { OrderStatusPills } from '../../components/orders/orderStatus'
import { ORDER_SOURCE_LABEL } from '../../components/orders/orderLabels'
import { useNow } from '../../hooks/useNow'
import { pad2 } from '../../utils/format'

const TABS: { key: OrderState | ''; label: string }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'AWAITING', label: 'Chờ thanh toán' },
  { key: 'PAID', label: 'Đã thanh toán' },
  { key: 'OVERDUE', label: 'Quá hạn' },
  { key: 'CANCELLED', label: 'Đã huỷ' },
]

const SORTS = [
  { key: '', label: 'Mới nhất' },
  { key: 'gia-cao', label: 'Giá trị cao nhất' },
  { key: 'gia-thap', label: 'Giá trị thấp nhất' },
  { key: 'han-gap', label: 'Hạn thanh toán gấp' },
]

/**
 * Đơn mua (Quản_lí_đơn_buyer.html). Mỗi phiên đã thắng (GET /bids/me?status=WON) là một dòng; phiên đã trả tiền kèm đơn thật từ GET /orders. Đơn Mua trên sàn giá cố định, trạng thái giao hàng, huỷ đơn: chưa có backend.
 */
export function BuyerOrdersPage() {
  return (
    <BuyerLayout title="Đơn mua">
      <Orders />
    </BuyerLayout>
  )
}

function Orders() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.key === params.get('trang-thai'))?.key ?? '') as OrderState | ''
  const sort = SORTS.find((s) => s.key === params.get('sap-xep'))?.key ?? ''
  const keyword = params.get('q') ?? ''
  const [draft, setDraft] = useState(keyword)
  const now = useNow()

  const set = (k: string, v: string | null) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev)
      if (v) p.set(k, v)
      else p.delete(k)
      return p
    }, { replace: true })

  useEffect(() => {
    const t = setTimeout(() => { if (draft.trim() !== keyword) set('q', draft.trim() || null) }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, keyword])

  const data = useAsync(() => loadOrders(keyword), `orders-${keyword}`)
  const all = data.data ?? []
  const count = (s: OrderState | '') => (s ? all.filter((o) => o.state === s).length : all.length)
  const list = all
    .filter((o) => !tab || o.state === tab)
    .sort((a, b) =>
      sort === 'gia-cao' ? b.price - a.price
        : sort === 'gia-thap' ? a.price - b.price
          : sort === 'han-gap' ? Number(b.state === 'AWAITING') - Number(a.state === 'AWAITING') || Date.parse(a.dueAt) - Date.parse(b.dueAt)
            : 0,
    )
  const awaiting = all.filter((o) => o.state === 'AWAITING')
  const paidValue = all.filter((o) => o.state === 'PAID').reduce((s, o) => s + o.price, 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader trail={['Tài khoản người mua', 'Quản lý giao dịch']} title="Đơn mua" text="Theo dõi thanh toán và giao nhận các lô bạn đã thắng đấu giá." />

      <section aria-label="Tổng quan đơn mua" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label="Tổng đơn" icon="inventory_2" value={data.data ? all.length : '—'} sub="Phiên đấu giá đã thắng" />
        <StatTile
          label="Chờ thanh toán"
          icon="timer"
          tone={awaiting.length ? 'alert' : 'cyan'}
          value={data.data ? awaiting.length : '—'}
          sub={awaiting.length ? `Thanh toán trong ${24} giờ sau khi phiên kết thúc` : 'Không có đơn nào cần thanh toán'}
          action={awaiting.length > 1 ? <Link to="/buyer/cart" className="shrink-0 font-semibold text-luna-primary hover:underline">Thanh toán gộp</Link> : undefined}
        />
        <StatTile label="Đã thanh toán" icon="verified" value={<span className="text-luna-primary">{money(paidValue)}</span>} sub={`${count('PAID')} đơn`} />
      </section>

      <Banner tone="info" icon="info">
        Đơn mua hiện gồm các phiên đấu giá bạn đã thắng. Đơn Mua trên sàn giá cố định, theo dõi giao hàng chi tiết và huỷ đơn sẽ có khi hệ thống hoàn thiện.
      </Banner>

      {/* Bộ lọc */}
      <section className="flex flex-col gap-3">
        <div role="tablist" aria-label="Trạng thái đơn" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {TABS.map((t) => {
            const active = t.key === tab
            const n = data.data ? count(t.key) : null
            return (
              <button key={t.key || 'all'} role="tab" type="button" aria-selected={active} onClick={() => set('trang-thai', t.key || null)}
                className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${active ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'}`}>
                {t.label}
                {n != null && n > 0 && <span className={`luna-num rounded-full px-1.5 text-[10px] ${active ? 'bg-luna-surface/20' : t.key === 'AWAITING' ? 'bg-luna-danger/15 text-luna-danger' : 'bg-luna-elevated'}`}>{n}</span>}
              </button>
            )
          })}
        </div>
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            <input type="search" aria-label="Tìm đơn theo tên sản phẩm" placeholder="Tìm theo tên sản phẩm…" value={draft} onChange={(e) => setDraft(e.target.value)} className={`${inputCls} pl-10`} />
          </div>
          <Select label="Sắp xếp" value={sort} onChange={(v) => set('sap-xep', v || null)} className="md:w-60">
            {SORTS.map((s) => <option key={s.key || 'new'} value={s.key}>Sắp xếp: {s.label}</option>)}
          </Select>
        </div>
      </section>

      {data.loading && !data.data ? (
        <div className="flex flex-col gap-4" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-52 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
      ) : data.error ? (
        <EmptyBlock icon="cloud_off" title="Chưa tải được đơn mua" text={data.error} />
      ) : list.length === 0 ? (
        <EmptyBlock icon="inventory_2" title={all.length ? 'Không có đơn ở trạng thái này' : 'Bạn chưa có đơn mua nào'} text={all.length ? 'Chọn "Tất cả" để xem toàn bộ đơn.' : 'Khi bạn thắng một phiên đấu giá, đơn mua sẽ xuất hiện ở đây.'}>
          {!all.length && <Link to="/buyer/auctions" className={btnPrimary}><Icon name="gavel" className="text-base" />Khám phá phiên đấu giá</Link>}
        </EmptyBlock>
      ) : (
        <ul className="flex flex-col gap-4">
          {list.map((o) => <OrderCard key={o.bid.bid_id} order={o} now={now} />)}
        </ul>
      )}
    </div>
  )
}

function OrderCard({ order, now }: { order: Order; now: number }) {
  const { bid, state } = order
  const st = ORDER_STATE[state]
  const left = hmsLeft(order.dueAt, now)
  const border = state === 'AWAITING' ? 'border-luna-primary/40' : state === 'PAID' ? 'border-luna-line' : 'border-luna-line opacity-90'
  return (
    <li className={`overflow-hidden rounded-luna border bg-luna-elevated/50 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)] ${border}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-luna-line/60 bg-luna-card/60 px-5 py-3 text-xs text-luna-body">
        <span className="flex flex-wrap items-center gap-2">
          <span className="luna-num font-semibold text-luna-primary">#{bid.auction_id}</span>
          <span>•</span>
          <span>{relativeDay(bid.end_time, true)}</span>
          <span>•</span>
          <span className="rounded-full bg-luna-elevated px-2 py-0.5 font-semibold text-luna-text"><Icon name="gavel" className="mr-1 align-[-2px] text-xs" />{order.apiOrder ? ORDER_SOURCE_LABEL[order.apiOrder.source_type] : 'Đấu giá'}</span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {order.apiOrder ? <OrderStatusPills order={order.apiOrder} /> : <Pill tone={st.tone} icon={st.icon}>{st.label}</Pill>}
          {state === 'AWAITING' && !left.done && <span className="luna-num font-semibold text-luna-primary-soft">Hết hạn sau {pad2(left.h)}:{pad2(left.m)}:{pad2(left.s)}</span>}
        </span>
      </div>
      <div className="flex flex-col gap-5 p-5 md:flex-row md:items-center">
        <Link to={orderHref(bid.auction_id)} className="relative size-24 shrink-0 overflow-hidden rounded-luna-sm bg-luna-card">
          <FallbackImg src={bid.image_url} categoryName="" alt="" />
          <span className="absolute bottom-1 right-1 rounded bg-luna-bg/80 px-1.5 text-[10px] font-semibold text-luna-text">x1</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={orderHref(bid.auction_id)} className="line-clamp-2 text-lg font-semibold text-luna-text hover:text-luna-primary">{bid.product_name}</Link>
          <p className="mt-1 text-xs text-luna-body">
            Mã sản phẩm: <span className="luna-num text-luna-text">{bid.product_id}</span> · Tiền cọc: <span className="luna-num text-luna-text">{money(bid.deposit.required_amount)}</span>
          </p>
          {state === 'PAID' && <p className="mt-2 flex items-center gap-1.5 text-xs text-luna-success"><Icon name="local_shipping" className="text-sm" />Đã thanh toán, người bán chuẩn bị giao qua GHN.</p>}
          {state === 'OVERDUE' && <p className="mt-2 text-xs text-luna-danger">Đã quá hạn thanh toán {24} giờ. Tiền cọc bị giữ lại theo quy định.</p>}
          {state === 'CANCELLED' && <p className="mt-2 text-xs text-luna-body">Đơn đã huỷ, tiền cọc đã hoàn về ví.</p>}
        </div>
        <div className="flex shrink-0 flex-col gap-3 md:items-end">
          <div className="md:text-right">
            <p className="text-[11px] uppercase tracking-wider text-luna-body">Giá gõ búa</p>
            <p className="luna-num text-xl font-bold text-luna-primary">{money(order.price)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={orderHref(bid.auction_id)} className={`${btnGhost} !px-4 !py-2`}>Xem chi tiết</Link>
            {state === 'AWAITING' && <Link to={payHref(bid.auction_id)} className={`${btnPrimary} !px-4 !py-2`}><Icon name="account_balance_wallet" className="text-base" />Thanh toán ngay</Link>}
            {state === 'PAID' && <Link to={`${orderHref(bid.auction_id)}/tra-hang`} className={`${btnGhost} !px-4 !py-2`}>Yêu cầu trả hàng</Link>}
          </div>
        </div>
      </div>
    </li>
  )
}
