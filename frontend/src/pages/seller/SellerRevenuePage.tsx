import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pill, StatTile } from '../../components/buyer/BuyerUi'
import { btnPrimary, inputCls, relativeDay } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { loadSales, saleHref } from '../../components/seller/orders/sellerOrderData'
import type { Sale, SaleState } from '../../components/seller/orders/sellerOrderData'

const FILTERS: { key: SaleState | ''; label: string }[] = [
  { key: '', label: 'Tất cả giao dịch' },
  { key: 'PAID', label: 'Người mua đã trả' },
  { key: 'AWAITING', label: 'Chờ thanh toán' },
  { key: 'FORFEITED', label: 'Cọc tịch thu' },
]

const STATE_TEXT: Record<SaleState, { label: string; tone: 'ok' | 'warn' | 'cyan' }> = {
  PAID: { label: 'Chờ giao hàng & giữ 7 ngày', tone: 'cyan' },
  AWAITING: { label: 'Chờ người mua thanh toán', tone: 'warn' },
  FORFEITED: { label: 'Cọc tịch thu · phần của bạn', tone: 'ok' },
}

/** Doanh thu & quyết toán (Doanh_thu_seller.html) */
export function SellerRevenuePage() {
  return (
    <SellerLayout title="Doanh thu">
      <Revenue />
    </SellerLayout>
  )
}

const monthKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

function Revenue() {
  const res = useAsync(loadSales, 'seller-sales')
  const [filter, setFilter] = useState<SaleState | ''>('')
  const [draft, setDraft] = useState('')
  const [keyword, setKeyword] = useState('')

  const sales = useMemo(() => res.data?.sales ?? [], [res.data])
  const sum = (pred: (s: Sale) => boolean, pick: (s: Sale) => number = (s) => s.price) => sales.filter(pred).reduce((n, s) => n + pick(s), 0)

  // 6 tháng gần nhất: tổng giá gõ búa của phiên người mua đã thanh toán
  const months = useMemo(() => {
    const now = new Date()
    const keys = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)
      return { key: monthKey(d.toISOString()), label: `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}` }
    })
    return keys.map((m) => {
      const rows = sales.filter((s) => s.state === 'PAID' && monthKey(s.auction.end_time) === m.key)
      return { ...m, value: rows.reduce((n, s) => n + s.price, 0), count: rows.length }
    })
  }, [sales])

  const rows = sales.filter((s) => (!filter || s.state === filter) && (!keyword || s.auction.product_name.toLowerCase().includes(keyword) || s.auction.auction_id.toLowerCase().includes(keyword)))
  const submit = (e: FormEvent) => { e.preventDefault(); setKeyword(draft.trim().toLowerCase()) }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        trail={['Kênh người bán', 'Doanh thu']}
        title="Doanh thu & quyết toán"
        text="Theo dõi giá trị bán qua đấu giá, tiền người mua đã trả và phần tiền cọc bạn nhận khi người thắng không thanh toán."
        aside={<Link to="/seller/orders" className={btnPrimary}><Icon name="receipt_long" className="text-base" />Đơn bán</Link>}
      />

      {res.loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
      ) : !res.data ? (
        <EmptyBlock icon="cloud_off" title="Không tải được doanh thu" text={res.error || 'Vui lòng thử lại sau.'}>
          <button type="button" onClick={() => window.location.reload()} className={btnPrimary}>Tải lại</button>
        </EmptyBlock>
      ) : (
        <>
          <section aria-label="Số liệu doanh thu" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatTile label="Người mua đã trả" icon="check_circle" value={<span className="text-luna-primary">{money(sum((s) => s.state === 'PAID'))}</span>} sub={`${sales.filter((s) => s.state === 'PAID').length} phiên · trước phí`} />
            <StatTile label="Chờ người mua thanh toán" icon="hourglass_top" value={money(sum((s) => s.state === 'AWAITING'))} sub={`${sales.filter((s) => s.state === 'AWAITING').length} phiên trong hạn 24 giờ`} />
            <StatTile label="Cọc tịch thu bạn nhận" icon="gavel" value={money(sum((s) => s.state === 'FORFEITED', (s) => s.forfeitShare))} sub="70% cọc người thắng (ước tính)" />
            <StatTile label="Phiên không có người mua" icon="remove_shopping_cart" value={res.data.unsold.length} sub="Có thể đấu giá lại" />
          </section>

          <section className="grid items-start gap-6 lg:grid-cols-12">
            <div className="min-w-0 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 lg:col-span-8">
              <h2 className="text-lg font-semibold text-luna-text">Giá trị người mua đã trả theo tháng</h2>
              <p className="mb-4 text-xs text-luna-body">Tổng giá gõ búa các phiên đã thanh toán, 6 tháng gần nhất (trước phí).</p>
              <MonthBars data={months} />
            </div>
            <div className="flex flex-col gap-4 rounded-luna border border-luna-primary/30 bg-luna-primary/5 p-5 lg:col-span-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-luna-text"><Icon name="verified_user" className="text-xl text-luna-primary" />Khi nào tiền được chuyển cho bạn?</h2>
              <ol className="flex flex-col gap-3 text-sm text-luna-body">
                {[
                  'Người mua thanh toán đủ trong 24 giờ sau khi phiên kết thúc.',
                  'Bạn bàn giao hàng cho GHN trong 48 giờ (tối đa 72 giờ).',
                  'Tiền được giữ 7 ngày sau khi giao; chuyển cho bạn nếu không có yêu cầu trả hàng.',
                ].map((t, i) => (
                  <li key={t} className="flex gap-3"><span className="luna-num grid size-6 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-[11px] font-bold text-luna-primary">{i + 1}</span>{t}</li>
                ))}
              </ol>
              <p className="text-xs leading-relaxed text-luna-body">Người thắng không thanh toán: cọc bị tịch thu, chia 70% cho bạn và 30% cho sàn.</p>
            </div>
          </section>

          <Banner tone="info" icon="info">
            Lịch giải ngân, phí & hoa hồng thực trừ và tài khoản ngân hàng nhận tiền sẽ hiện khi hệ thống có dữ liệu quyết toán. Số liệu dưới đây dựng từ kết quả phiên đấu giá.
          </Banner>

          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                  <button key={f.key || 'all'} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${filter === f.key ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}>
                    {f.label}<span className="luna-num rounded-full bg-luna-elevated px-1.5 text-[11px]">{f.key ? sales.filter((s) => s.state === f.key).length : sales.length}</span>
                  </button>
                ))}
              </div>
              <form role="search" onSubmit={submit} className="relative lg:w-80">
                <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
                <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Tìm giao dịch" placeholder="Tìm theo mã phiên, tên hiện vật…" className={`${inputCls} !pl-10`} />
              </form>
            </div>

            {rows.length === 0 ? (
              <div className="rounded-luna border border-luna-line bg-luna-elevated/40 p-6 text-center text-sm text-luna-body">Không có giao dịch nào.</div>
            ) : (
              <div className="overflow-x-auto rounded-luna border border-luna-line bg-luna-elevated/40">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-luna-line text-[11px] uppercase tracking-wider text-luna-body">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Mã phiên & hiện vật</th>
                      <th className="px-4 py-3 font-semibold">Kênh bán</th>
                      <th className="px-4 py-3 font-semibold">Kết thúc</th>
                      <th className="px-4 py-3 text-right font-semibold">Giá trị giao dịch</th>
                      <th className="px-4 py-3 text-right font-semibold">Ghi nhận cho bạn</th>
                      <th className="px-4 py-3 font-semibold">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-luna-line/60">
                    {rows.map((s) => {
                      const t = STATE_TEXT[s.state]
                      return (
                        <tr key={s.auction.auction_id} className="hover:bg-luna-elevated/30">
                          <td className="px-4 py-3">
                            <Link to={saleHref(s.auction.auction_id)} className="block hover:text-luna-primary">
                              <span className="luna-num block text-xs text-luna-body">#{s.auction.auction_id}</span>
                              <span className="line-clamp-1 font-medium text-luna-text">{s.auction.product_name}</span>
                            </Link>
                          </td>
                          <td className="px-4 py-3"><Pill tone="mute">{s.state === 'FORFEITED' ? 'Cọc tịch thu' : 'Đấu giá'}</Pill></td>
                          <td className="whitespace-nowrap px-4 py-3 text-luna-body">{relativeDay(s.auction.end_time)}</td>
                          <td className="luna-num whitespace-nowrap px-4 py-3 text-right text-luna-text">{money(s.state === 'FORFEITED' ? s.deposit : s.price)}</td>
                          <td className="luna-num whitespace-nowrap px-4 py-3 text-right font-semibold text-luna-primary">
                            {s.state === 'FORFEITED' ? `≈ ${money(s.forfeitShare)}` : s.state === 'PAID' ? <span title="Trước phí & hoa hồng">{money(s.price)}*</span> : '—'}
                          </td>
                          <td className="px-4 py-3"><Pill tone={t.tone}>{t.label}</Pill></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                <p className="border-t border-luna-line px-4 py-2 text-[11px] text-luna-body">* Trước phí dịch vụ & hoa hồng. Tiền cọc tịch thu ước tính theo 10% giá khởi điểm.</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

/** Cột theo tháng: một chuỗi, một màu, đáy bo 4px, tooltip khi rê chuột / chạm */
function MonthBars({ data }: { data: { key: string; label: string; value: number; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(...data.map((d) => d.value), 1)
  const empty = data.every((d) => d.value === 0)
  return (
    <div className="relative">
      {empty && <p className="absolute inset-0 z-10 grid place-items-center text-sm text-luna-body">Chưa có phiên nào được thanh toán trong 6 tháng qua.</p>}
      <div className={`flex h-56 items-end gap-3 border-b border-luna-line pb-px sm:gap-5 ${empty ? 'opacity-30' : ''}`} role="list" aria-label="Giá trị theo tháng">
        {data.map((d, i) => {
          const h = d.value ? Math.max(4, (d.value / max) * 100) : 0
          return (
            <div
              key={d.key}
              role="listitem"
              aria-label={`${d.label}: ${money(d.value)}, ${d.count} phiên`}
              tabIndex={0}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="relative flex h-full flex-1 cursor-default items-end justify-center outline-none"
            >
              {hover === i && (
                <span className="absolute bottom-full z-20 mb-2 whitespace-nowrap rounded-luna-sm border border-luna-line bg-luna-card px-3 py-2 text-xs shadow-xl" style={{ bottom: `${h}%` }}>
                  <span className="block font-semibold text-luna-text">{d.label}</span>
                  <span className="luna-num block text-luna-primary">{money(d.value)}</span>
                  <span className="block text-luna-body">{d.count} phiên</span>
                </span>
              )}
              <span className={`w-full max-w-12 rounded-t-[4px] transition-colors ${hover === i ? 'bg-luna-primary' : 'bg-luna-primary/70'}`} style={{ height: `${h}%` }} />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-3 sm:gap-5">
        {data.map((d) => <span key={d.key} className="flex-1 text-center text-[11px] text-luna-body">{d.label}</span>)}
      </div>
    </div>
  )
}
