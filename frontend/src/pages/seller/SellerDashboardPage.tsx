import { Link } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pill, StatTile } from '../../components/buyer/BuyerUi'
import type { PillTone } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { hmsLeft, money, startText, timeLeftText } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { PAY_HOURS, awaitingPayment, consignmentHref, inventoryHref, loadSellerDashboard, productHref, sellerAuctionHref } from '../../components/seller/dashboard/dashboardData'
import type { SellerDashboard } from '../../components/seller/dashboard/dashboardData'
import { useNow } from '../../hooks/useNow'
import { pad2 } from '../../utils/format'
import type { SellerAuction } from '../../types/sellerAuction'

/** Tổng quan kinh doanh của người bán (Tổng_quan_seller.html) */
export function SellerDashboardPage() {
  return (
    <SellerLayout title="Tổng quan người bán">
      <Dashboard />
    </SellerLayout>
  )
}

type Task = { key: string; tone: PillTone; badge: string; title: string; text: string; meta?: string; action: string; to: string; due?: number }

function buildTasks(d: SellerDashboard, now: number): Task[] {
  const tasks: Task[] = []
  for (const c of d.consignments ?? []) {
    if (c.status === 'DISCREPANCY') tasks.push({ key: `c-${c.consignment_id}`, tone: 'alert', badge: 'Cần phản hồi', title: `Chênh lệch nhập kho · ${c.consignment_id}`, text: c.product_name, meta: 'Kho phát hiện hiện vật khác mô tả, hãy xác nhận hoặc rút ký gửi.', action: 'Xem chênh lệch', to: consignmentHref(c.consignment_id) })
    else if (c.status === 'PROPOSED') tasks.push({ key: `c-${c.consignment_id}`, tone: 'warn', badge: 'Đề xuất mới', title: `Phản hồi đề xuất ký gửi ${c.consignment_id}`, text: c.product_name, meta: c.service_type === 'PREMIUM' ? 'Gói Premium' : 'Gói Online', action: 'Xem đề xuất', to: consignmentHref(c.consignment_id) })
    else if (c.status === 'ACCEPTED') tasks.push({ key: `c-${c.consignment_id}`, tone: 'cyan', badge: 'Chờ phí dịch vụ', title: `Thanh toán phí ký gửi ${c.consignment_id}`, text: c.product_name, meta: 'Thanh toán phí để kho tạo lệnh nhập hàng.', action: 'Thanh toán phí', to: consignmentHref(c.consignment_id) })
    else if (c.status === 'UNSOLD') tasks.push({ key: `c-${c.consignment_id}`, tone: 'mute', badge: 'Không bán được', title: `Đăng lại phiên · ${c.consignment_id}`, text: c.product_name, meta: 'Phiên kết thúc không có người thắng, bạn có thể yêu cầu đăng lại.', action: 'Đăng lại', to: `${consignmentHref(c.consignment_id)}/relist` })
  }
  for (const p of d.rejectedProducts) {
    const revision = p.revision_status === 'REJECTED'
    tasks.push({ key: `p-${p.product_id}`, tone: 'alert', badge: revision ? 'Bản sửa không đạt' : 'Bị từ chối', title: `Sửa và gửi lại: ${p.name}`, text: p.category_name, meta: revision ? 'Bản đang bán vẫn giữ nguyên. Xem phản hồi trong chi tiết sản phẩm.' : 'Xem phản hồi của bộ phận thẩm định trong chi tiết sản phẩm.', action: 'Xem & sửa', to: productHref(p.product_id) })
  }
  for (const a of d.ended.filter((x) => awaitingPayment(x, now))) {
    tasks.push({ key: `a-${a.auction_id}`, tone: 'warn', badge: 'Chờ thanh toán', title: `Người thắng chưa thanh toán · ${a.product_name}`, text: `Giá gõ búa ${money(a.hammer_price)}`, meta: `Người thắng có ${PAY_HOURS} giờ để thanh toán. Quá hạn, tiền cọc của họ bị giữ lại.`, action: 'Xem phiên', to: sellerAuctionHref(a.auction_id), due: Date.parse(a.end_time) + PAY_HOURS * 3_600_000 })
  }
  return tasks
}

function Dashboard() {
  const res = useAsync(loadSellerDashboard, 'seller-dashboard')
  const now = useNow(1000)

  const header = (
    <PageHeader
      trail={['Kênh người bán', 'Tổng quan']}
      title="Tổng quan kinh doanh"
      text="Theo dõi sản phẩm chờ duyệt, hồ sơ ký gửi và các phiên đấu giá của bạn theo thời gian thực."
      aside={
        <div className="flex flex-wrap gap-2">
          <Link to="/seller/inventory" className={btnGhost}><Icon name="inventory_2" className="text-base" />Quản lý kho</Link>
          <Link to="/seller/inventory/new" className={btnPrimary}><Icon name="add_circle" className="text-base" />Thêm sản phẩm</Link>
        </div>
      }
    />
  )

  if (res.loading) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-32 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
        <div className="h-96 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />
      </div>
    )
  }
  if (!res.data) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyBlock icon="cloud_off" title="Chưa tải được số liệu" text={res.error || 'Vui lòng thử lại sau.'}>
          <button type="button" onClick={() => window.location.reload()} className={btnPrimary}>Tải lại</button>
        </EmptyBlock>
      </div>
    )
  }

  const d = res.data
  const tasks = buildTasks(d, now)
  const urgent = tasks.filter((t) => t.tone === 'alert').length
  const awaiting = d.ended.filter((a) => awaitingPayment(a, now))
  const consignOpen = d.consignments?.filter((c) => !['SCHEDULED', 'WITHDRAWN', 'UNSOLD'].includes(c.status)).length
  const sold = d.ended.filter((a) => a.hammer_price != null)

  return (
    <div className="flex flex-col gap-8">
      {header}

      {urgent > 0 && (
        <Banner tone="alert" icon="priority_high" title={`${urgent} việc cần xử lý gấp`} action={<a href="#viec-can-lam" className={btnGhost}><Icon name="bolt" className="text-base" />Xử lý ngay</a>}>
          Phản hồi sớm các hồ sơ bị từ chối và chênh lệch nhập kho để không ảnh hưởng điểm uy tín người bán.
        </Banner>
      )}

      <section aria-label="Số liệu chính" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Sản phẩm chờ duyệt" icon="fact_check" value={d.pendingProducts ?? '—'} sub="Bộ phận thẩm định đang xem" action={d.pendingProducts ? <Link to={inventoryHref('PENDING_REVIEW', d.pendingInventory)} className="shrink-0 text-luna-primary hover:underline">Xem</Link> : undefined} />
        <StatTile label="Bị từ chối" icon="report" tone={d.rejectedProducts.length ? 'alert' : 'cyan'} value={d.rejectedProducts.length} sub={d.rejectedProducts.length ? 'Cần sửa và gửi lại' : 'Không có hồ sơ bị từ chối'} action={d.rejectedProducts.length ? <Link to={inventoryHref('REJECTED', d.rejectedInventory)} className="shrink-0 text-luna-danger hover:underline">Xem</Link> : undefined} />
        <StatTile label="Phiên đang diễn ra" icon="gavel" value={d.summary?.live ?? d.live.length} sub={d.summary?.highest_live_bid ? <>Giá cao nhất <span className="luna-num text-luna-text">{money(d.summary.highest_live_bid)}</span></> : 'Chưa có lượt đặt giá'} />
        <StatTile label="Phiên sắp mở" icon="event_upcoming" value={d.summary?.upcoming ?? d.upcoming.length} sub={d.summary?.next_open_time ? `Gần nhất: ${startText(d.summary.next_open_time)}` : 'Chưa có phiên lên lịch'} />
        <StatTile label="Ký gửi đang xử lý" icon="move_to_inbox" value={consignOpen ?? '—'} sub={d.consignments ? 'Hồ sơ chưa lên lịch phiên' : 'Chưa kết nối được dữ liệu ký gửi'} />
      </section>

      <section className="grid items-start gap-6 lg:grid-cols-12">
        {/* Việc cần làm */}
        <div id="viec-can-lam" className="flex min-w-0 scroll-mt-24 flex-col gap-4 lg:col-span-7">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-luna-text">Việc cần làm</h2>
              <p className="text-xs text-luna-body"><span className="luna-num">{tasks.length}</span> việc ưu tiên</p>
            </div>
          </div>
          {tasks.length === 0 ? (
            <div className="flex items-center gap-3 rounded-luna border border-luna-line bg-luna-elevated/40 p-5 text-sm text-luna-body">
              <Icon name="task_alt" className="text-2xl text-luna-success" />Không có việc nào cần xử lý lúc này.
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {tasks.slice(0, 8).map((t) => {
                const left = t.due ? hmsLeft(new Date(t.due).toISOString(), now) : null
                return (
                  <li key={t.key} className={`flex flex-col gap-3 rounded-luna border p-4 sm:flex-row sm:items-center sm:justify-between ${t.tone === 'alert' ? 'border-luna-danger/40 bg-luna-danger-fill/30' : 'border-luna-line bg-luna-elevated/50'}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Pill tone={t.tone}>{t.badge}</Pill>
                        {left && !left.done && <span className="luna-num flex items-center gap-1 text-xs font-semibold text-luna-primary-soft"><Icon name="alarm" className="text-sm" />Còn {pad2(left.h)}:{pad2(left.m)}:{pad2(left.s)}</span>}
                      </div>
                      <h3 className="mt-2 line-clamp-1 font-semibold text-luna-text">{t.title}</h3>
                      <p className="line-clamp-1 text-sm text-luna-body">{t.text}</p>
                      {t.meta && <p className="mt-1 text-xs text-luna-muted">{t.meta}</p>}
                    </div>
                    <Link to={t.to} className={`${t.tone === 'alert' ? btnPrimary : btnGhost} shrink-0 justify-center`}>{t.action}</Link>
                  </li>
                )
              })}
            </ul>
          )}
          {awaiting.length > 0 && <p className="text-xs text-luna-body">Tiền bán được chuyển cho bạn sau khi người mua thanh toán và nhận hàng.</p>}
        </div>

        {/* Phiên đang diễn ra & sắp mở */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-semibold text-luna-text">Phiên đang diễn ra</h2>
            <Link to="/seller/auctions?tab=LIVE" className="flex items-center gap-1 text-sm text-luna-primary hover:underline">Xem tất cả<Icon name="arrow_forward" className="text-base" /></Link>
          </div>
          {d.live.length === 0 ? (
            <div className="rounded-luna border border-luna-line bg-luna-elevated/40 p-5 text-sm text-luna-body">Không có phiên nào đang diễn ra.</div>
          ) : (
            d.live.slice(0, 3).map((a) => <LiveCard key={a.auction_id} a={a} now={now} />)
          )}

          <section className="rounded-luna border border-luna-line bg-luna-elevated/40 p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold text-luna-text">Phiên sắp mở</h3>
              <span className="text-xs text-luna-body"><span className="luna-num">{d.summary?.upcoming ?? d.upcoming.length}</span> phiên đã lên lịch</span>
            </div>
            {d.upcoming.length === 0 ? (
              <p className="text-sm text-luna-body">Chưa có phiên nào được lên lịch.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-luna-line/60">
                {d.upcoming.map((a) => (
                  <li key={a.auction_id}>
                    <Link to={sellerAuctionHref(a.auction_id)} className="flex items-center justify-between gap-3 py-3 hover:text-luna-primary">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-luna-text">{a.product_name}</p>
                        <p className="text-xs text-luna-body">Mở lúc {startText(a.start_time)}{a.starting_price ? <> · KĐ <span className="luna-num">{money(a.starting_price)}</span></> : null}</p>
                      </div>
                      <Pill tone="cyan">Đã lên lịch</Pill>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </section>

      {/* Bán gần đây */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-luna-text">Phiên đã kết thúc gần đây</h2>
            <p className="text-sm text-luna-body">Kết quả gõ búa và tình trạng thanh toán của người thắng.</p>
          </div>
          <Link to="/seller/auctions?tab=ENDED" className={btnGhost}>Xem tất cả phiên</Link>
        </div>
        {d.ended.length === 0 ? (
          <div className="rounded-luna border border-luna-line bg-luna-elevated/40 p-5 text-sm text-luna-body">Chưa có phiên nào kết thúc.</div>
        ) : (
          <div className="overflow-x-auto rounded-luna border border-luna-line bg-luna-elevated/40">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-luna-line text-[11px] uppercase tracking-wider text-luna-body">
                <tr>
                  <th className="px-4 py-3 font-semibold">Sản phẩm</th>
                  <th className="px-4 py-3 font-semibold">Kênh bán</th>
                  <th className="px-4 py-3 text-right font-semibold">Giá gõ búa</th>
                  <th className="px-4 py-3 font-semibold">Kết thúc</th>
                  <th className="px-4 py-3 font-semibold">Thanh toán</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-luna-line/60">
                {d.ended.slice(0, 6).map((a) => (
                  <tr key={a.auction_id} className="hover:bg-luna-elevated/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="size-11 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated"><FallbackImg src={a.image_url} categoryName={a.category} alt="" /></div>
                        <div className="min-w-0">
                          <p className="line-clamp-1 font-medium text-luna-text">{a.product_name}</p>
                          <p className="luna-num text-xs text-luna-body">#{a.auction_id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Pill tone="mute">Đấu giá</Pill></td>
                    <td className="luna-num whitespace-nowrap px-4 py-3 text-right font-semibold text-luna-text">{a.hammer_price != null ? money(a.hammer_price) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-luna-body">{relativeDay(a.end_time)}</td>
                    <td className="px-4 py-3"><Settlement a={a} now={now} /></td>
                    <td className="px-4 py-3 text-right"><Link to={sellerAuctionHref(a.auction_id)} className="text-sm text-luna-primary hover:underline">Chi tiết</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {sold.length > 0 && (
          <p className="text-xs text-luna-body">
            Tổng giá gõ búa của <span className="luna-num">{sold.length}</span> phiên có người thắng (tối đa 50 phiên gần nhất): <span className="luna-num font-semibold text-luna-text">{money(sold.reduce((s, a) => s + (a.hammer_price ?? 0), 0))}</span>
          </p>
        )}
      </section>
    </div>
  )
}

function Settlement({ a, now }: { a: SellerAuction; now: number }) {
  if (a.hammer_price == null) return <Pill tone="mute">Không có người thắng</Pill>
  if (a.settlement_status === 'COMPLETED') return <Pill tone="ok" icon="check_circle">Người mua đã thanh toán</Pill>
  if (awaitingPayment(a, now)) return <Pill tone="warn">Chờ thanh toán · {timeLeftText(new Date(Date.parse(a.end_time) + PAY_HOURS * 3_600_000).toISOString(), now).replace('Còn ', 'còn ')}</Pill>
  return <Pill tone="alert">Quá hạn thanh toán</Pill>
}

function LiveCard({ a, now }: { a: SellerAuction; now: number }) {
  const left = hmsLeft(a.end_time, now)
  const closing = !left.done && left.h === 0 && left.m < 10
  return (
    <article className="flex gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-4">
      <div className="relative size-24 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated">
        <FallbackImg src={a.image_url} categoryName={a.category} alt="" />
        <span className="absolute left-1 top-1 flex items-center gap-1 rounded-full bg-luna-danger px-1.5 py-0.5 text-[9px] font-bold text-luna-on-primary"><span className="size-1.5 rounded-full bg-luna-surface motion-safe:animate-pulse" />LIVE</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="luna-num text-xs text-luna-body">Phiên #{a.auction_id}</p>
        <h3 className="line-clamp-1 font-semibold text-luna-text">{a.product_name}</h3>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="luna-num text-lg font-bold text-luna-primary">{money(a.current_bid ?? a.starting_price ?? null)}</p>
          <p className="text-xs text-luna-body"><span className="luna-num text-luna-text">{a.bid_count}</span> lượt · <span className="luna-num text-luna-text">{a.bidder_count}</span> người</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className={`luna-num flex items-center gap-1 text-xs font-semibold ${closing ? 'text-luna-danger' : 'text-luna-primary-soft'}`}>
            <Icon name="timer" className="text-sm" />{left.done ? 'Đang chốt kết quả' : `${closing ? 'Sắp gõ búa ' : 'Còn '}${pad2(left.h)}:${pad2(left.m)}:${pad2(left.s)}`}
          </span>
          <Link to={sellerAuctionHref(a.auction_id)} className="flex items-center gap-1 text-xs text-luna-primary hover:underline">Theo dõi<Icon name="open_in_new" className="text-sm" /></Link>
        </div>
      </div>
    </article>
  )
}
