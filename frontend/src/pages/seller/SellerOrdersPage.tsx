import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pager, Pill, StatTile } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { hmsLeft, money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { OrderStatusPills } from '../../components/orders/orderStatus'
import { ORDER_SOURCE_LABEL } from '../../components/orders/orderLabels'
import { SALE_STATE, loadSales, saleHref } from '../../components/seller/orders/sellerOrderData'
import type { Sale, SaleState } from '../../components/seller/orders/sellerOrderData'
import { useNow } from '../../hooks/useNow'
import { pad2 } from '../../utils/format'

const PAGE_SIZE = 8
const TABS: { key: SaleState | ''; label: string }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'AWAITING', label: 'Chờ thanh toán' },
  { key: 'PAID', label: 'Đã thanh toán' },
  { key: 'FORFEITED', label: 'Tịch thu cọc' },
]

/** Quản lý đơn bán (Quản_lí_đơn_seller.html) */
export function SellerOrdersPage() {
  return (
    <SellerLayout title="Đơn bán">
      <Orders />
    </SellerLayout>
  )
}

function Orders() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.key === params.get('trang-thai'))?.key ?? '') as SaleState | ''
  const keyword = (params.get('q') ?? '').trim().toLowerCase()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [draft, setDraft] = useState(params.get('q') ?? '')
  const res = useAsync(loadSales, 'seller-sales')
  const now = useNow(1000)

  const sales = useMemo(() => res.data?.sales ?? [], [res.data])
  const filtered = useMemo(
    () => sales.filter((s) => (!tab || s.state === tab) && (!keyword || s.auction.product_name.toLowerCase().includes(keyword) || s.auction.auction_id.toLowerCase().includes(keyword) || (s.buyer ?? '').toLowerCase().includes(keyword))),
    [sales, tab, keyword],
  )
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const count = (k: SaleState | '') => (k ? sales.filter((s) => s.state === k).length : sales.length)
  const paidValue = sales.filter((s) => s.state === 'PAID').reduce((n, s) => n + s.price, 0)

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }
  const submit = (e: FormEvent) => { e.preventDefault(); update({ q: draft.trim() || undefined }) }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        trail={['Kênh người bán', 'Đơn bán']}
        title="Quản lý đơn bán"
        text="Theo dõi các lô đấu giá đã có người thắng: thanh toán của người mua, bàn giao hàng và tiền cọc khi người thắng không thanh toán."
        aside={<Link to="/seller/revenue" className={btnGhost}><Icon name="payments" className="text-base" />Doanh thu</Link>}
      />

      {res.loading ? (
        <div className="flex flex-col gap-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-40 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
      ) : !res.data ? (
        <EmptyBlock icon="cloud_off" title="Không tải được đơn bán" text={res.error || 'Vui lòng thử lại sau.'}>
          <button type="button" onClick={() => window.location.reload()} className={btnPrimary}>Tải lại</button>
        </EmptyBlock>
      ) : (
        <>
          <section aria-label="Tổng quan đơn bán" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatTile label="Chờ người mua thanh toán" icon="pending_actions" tone={count('AWAITING') ? 'alert' : 'cyan'} value={count('AWAITING')} sub={`Hạn ${24} giờ sau khi phiên kết thúc`} />
            <StatTile label="Đã thanh toán" icon="local_shipping" value={count('PAID')} sub="Chuẩn bị bàn giao hàng" />
            <StatTile label="Tịch thu cọc" icon="gavel" value={count('FORFEITED')} sub="Bạn nhận 70% tiền cọc" />
            <StatTile label="Giá trị đã thanh toán" icon="account_balance_wallet" value={<span className="text-luna-primary">{money(paidValue)}</span>} sub="Tổng giá gõ búa" />
          </section>

          <Banner tone="info" icon="info">
            Đơn bán hiện gồm các phiên đấu giá đã có người thắng. Đơn Mua ngay, xác nhận đơn, tạo vận đơn GHN và xử lý huỷ / trả hàng sẽ có khi hệ thống hoàn thiện.
          </Banner>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div role="tablist" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
              {TABS.map((t) => (
                <button
                  key={t.key || 'all'}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => update({ 'trang-thai': t.key || undefined })}
                  className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${tab === t.key ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}
                >
                  {t.label}<span className="luna-num rounded-full bg-luna-elevated px-1.5 text-[11px]">{count(t.key)}</span>
                </button>
              ))}
            </div>
            <form role="search" onSubmit={submit} className="relative lg:w-96">
              <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
              <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Tìm đơn bán" placeholder="Tìm theo mã phiên, tên sản phẩm, người mua…" className={`${inputCls} !pl-10`} />
            </form>
          </div>

          {shown.length === 0 ? (
            <EmptyBlock icon="receipt_long" title={sales.length ? 'Không có đơn nào khớp bộ lọc' : 'Chưa có đơn bán nào'} text={sales.length ? 'Thử đổi trạng thái hoặc từ khoá.' : 'Đơn bán xuất hiện khi một phiên đấu giá của bạn kết thúc có người thắng.'}>
              {sales.length ? <button type="button" onClick={() => { setDraft(''); setParams({}) }} className={btnPrimary}>Đặt lại bộ lọc</button> : <Link to="/seller/auctions" className={btnPrimary}>Xem phiên đấu giá</Link>}
            </EmptyBlock>
          ) : (
            <>
              <ul className="flex flex-col gap-4">
                {shown.map((s) => <OrderCard key={s.auction.auction_id} s={s} now={now} />)}
              </ul>
              <Pager page={current} totalPages={totalPages} total={filtered.length} shown={shown.length} size={PAGE_SIZE} unit="đơn" onChange={(p) => update({ page: String(p) })} />
            </>
          )}
        </>
      )}
    </div>
  )
}

function OrderCard({ s, now }: { s: Sale; now: number }) {
  const a = s.auction
  const st = SALE_STATE[s.state]
  const left = s.state === 'AWAITING' && !s.awaitingSeller ? hmsLeft(s.payDue, now) : null
  return (
    <li className={`overflow-hidden rounded-luna border ${s.state === 'AWAITING' ? 'border-luna-primary/30' : s.state === 'FORFEITED' ? 'border-luna-danger/30' : 'border-luna-line'} bg-luna-elevated/50`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-luna-line bg-luna-card/60 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-luna-body">
          <span className="luna-num font-semibold text-luna-text">#{a.auction_id}</span>
          <span>Kết thúc {relativeDay(a.end_time, true)}</span>
          <Pill tone="mute" icon="gavel">{s.apiOrder ? ORDER_SOURCE_LABEL[s.apiOrder.source_type] : 'Đấu giá'}</Pill>
          {s.buyer && <span className="flex items-center gap-1"><Icon name="person" className="text-sm" />Người thắng: <span className="text-luna-text">{s.buyer}</span></span>}
        </div>
        {s.apiOrder ? <OrderStatusPills order={s.apiOrder} /> : <Pill tone={st.tone} icon={st.icon}>{st.label}</Pill>}
      </div>
      <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_280px] md:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <div className="size-20 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated"><FallbackImg src={a.image_url} categoryName={a.category} alt="" /></div>
          <div className="min-w-0">
            <p className="text-xs text-luna-body">{a.category} · Số lượng 01</p>
            <h3 className="line-clamp-2 font-semibold text-luna-text">{a.product_name}</h3>
            <p className="mt-1 text-xs text-luna-body">Giá gõ búa <span className="luna-num text-base font-bold text-luna-text">{money(s.price)}</span></p>
          </div>
        </div>
        {s.state === 'AWAITING' && s.awaitingSeller && (
          <div className="rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-luna-primary-soft"><Icon name="straighten" className="text-base" />Chờ bạn bổ sung số đo đóng gói</p>
            <p className="mt-1 text-xs leading-relaxed text-luna-body">Bạn cần bổ sung số đo đóng gói (khối lượng, dài, rộng, cao) để người thắng thanh toán. Hạn thanh toán chỉ bắt đầu tính khi bản bổ sung được duyệt.</p>
          </div>
        )}
        {s.state === 'AWAITING' && left && (
          <div className="rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 p-3">
            <p className="luna-num flex items-center gap-1.5 text-sm font-semibold text-luna-primary-soft"><Icon name="alarm" className="text-base" />Còn {pad2(left.h)}:{pad2(left.m)}:{pad2(left.s)} để người thắng thanh toán</p>
            <p className="mt-1 text-xs leading-relaxed text-luna-body">Quá hạn, cọc của người thắng bị tịch thu; bạn nhận 70% (≈ <span className="luna-num">{money(s.forfeitShare)}</span>).</p>
          </div>
        )}
        {s.state === 'PAID' && (
          <div className="rounded-luna-sm border border-luna-primary/30 bg-luna-primary/5 p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-luna-primary"><Icon name="local_shipping" className="text-base" />Chuẩn bị bàn giao hàng</p>
            <p className="mt-1 text-xs leading-relaxed text-luna-body">Bàn giao cho GHN trong 48 giờ (tối đa 72 giờ) kể từ khi người mua thanh toán.</p>
          </div>
        )}
        {s.state === 'FORFEITED' && (
          <div className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/30 p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-luna-danger"><Icon name="gavel" className="text-base" />Người thắng không thanh toán</p>
            <p className="mt-1 text-xs leading-relaxed text-luna-body">Bạn nhận 70% tiền cọc bị tịch thu: <span className="luna-num font-semibold text-luna-text">≈ {money(s.forfeitShare)}</span>. Lô không chuyển cho người khác.</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-luna-line px-4 py-3 sm:px-5">
        {s.state === 'PAID' && <span className="inline-flex items-center gap-1.5 self-center text-xs text-luna-body"><Icon name="local_shipping" className="text-base text-luna-primary" />Vận đơn GHN được tạo tự động</span>}
        <Link to={saleHref(a.auction_id)} className={btnPrimary}>Xem chi tiết<Icon name="chevron_right" className="text-base" /></Link>
      </div>
    </li>
  )
}
