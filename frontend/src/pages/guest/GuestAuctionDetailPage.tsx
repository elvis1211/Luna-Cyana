import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { AuctionCard, FallbackImg } from '../../components/guest/LunaCards'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { categoryArt } from '../../components/guest/lunaHomeData'
import { depositFor, incrementPercent, money, startText } from '../../components/guest/lunaFormat'
import { Breadcrumb, EmptyBlock, LunaSection, SectionHeading } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { useNow } from '../../hooks/useNow'
import { auctionService } from '../../services/auctionService'
import { liveAuctionService } from '../../services/liveAuctionService'
import { productService } from '../../services/productService'
import { useAuth } from '../../state/authStore'
import { getPrimaryRole } from '../../utils/roles'
import type { AuctionDetail } from '../../types/auction'
import type { ProductDetail } from '../../types/product'
import { ShopCard } from '../../components/shop/ShopCard'
import { PremiumBadge } from '../../components/guest/AuctionKind'

const pad = (n: number) => String(n).padStart(2, '0')

const RULES = [
  { icon: 'touch_app', title: '1. Trả giá thủ công hoặc Auto-bid',
    body: 'Trả giá tay hoặc bật Auto-bid với mức trần: hệ thống chỉ trả cao hơn đối thủ đúng một bước, không vượt trần. Giá hợp lệ thấp nhất là giá hiện tại cộng một bước.' },
  { icon: 'visibility_off', title: '2. Minh bạch sở hữu',
    body: 'Người bán không được trả giá vào phiên của chính mình. Khách chưa đăng nhập không xem được danh sách lượt trả giá.' },
  { icon: 'payments', title: '3. Nghĩa vụ thanh toán',
    body: 'Người thắng trả phần còn lại (giá chốt trừ cọc) trong 24 giờ. Quá hạn vì lý do cá nhân: mất 100% cọc (70% cho người bán, 30% cho nền tảng) và bị trừ 20 điểm uy tín.' },
  { icon: 'assignment_return', title: '4. Bảo lưu cọc an toàn',
    body: 'Người không thắng, phiên không đạt giá bảo lưu hoặc phiên bị huỷ: được hoàn 100% tiền cọc khi phiên kết thúc.' },
]

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Đang diễn ra',
  SCHEDULED: 'Sắp diễn ra',
  ENDED: 'Đã kết thúc',
  CANCELLED: 'Đã huỷ',
}

/** Chi tiết phiên + sản phẩm của phiên (cả hai API đều công khai cho khách). */
async function loadAuction(id: string): Promise<{ auction: AuctionDetail; product: ProductDetail | null }> {
  const auction = await auctionService.detail(id)
  const product = await productService.detail(auction.product_id).catch(() => null)
  return { auction, product }
}

function Countdown({ target, now, label }: { target: string; now: number; label: string }) {
  const total = Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000))
  const parts = [
    [Math.floor(total / 86400), 'Ngày'],
    [Math.floor((total % 86400) / 3600), 'Giờ'],
    [Math.floor((total % 3600) / 60), 'Phút'],
    [total % 60, 'Giây'],
  ] as const
  return (
    <div>
      <p className="mb-2 flex items-center justify-between text-xs text-luna-body">
        <span className="flex items-center gap-1"><Icon name="timer" className="text-base text-luna-primary" />{label}</span>
        <span>UTC+7</span>
      </p>
      <div role="timer" aria-label={`${parts.map(([v, u]) => `${v} ${u}`).join(' ')}`} className="grid grid-cols-4 gap-2">
        {parts.map(([v, u]) => (
          <div key={u} className="flex flex-col items-center rounded-luna-sm border border-luna-line bg-luna-surface py-2">
            <span className="luna-num text-2xl font-bold text-luna-primary">{pad(v)}</span>
            <span className="text-[10px] uppercase tracking-wider text-luna-body">{u}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function GuestAuctionDetailPage() {
  const { auctionId = '' } = useParams()
  const { user } = useAuth()
  const isBuyer = !!user && getPrimaryRole(user.roles) === 'BUYER'
  const now = useNow(1000)
  const data = useAsync(() => loadAuction(auctionId), auctionId)
  const [shot, setShot] = useState(0)
  const [tab, setTab] = useState<'desc' | 'cond' | 'lot'>('desc')

  const auction = data.data?.auction
  const product = data.data?.product ?? null
  const categoryName = product?.categoryName ?? ''
  const name = product?.productName ?? auction?.auction_name ?? `Phiên ${auctionId}`

  const similar = useAsync(
    () =>
      product
        ? liveAuctionService.list({ tab: 'LIVE_NOW', category_id: product.categoryId, page: 1, page_size: 4 })
            .then((r) => r.items.filter((x) => x.auction_id !== auction?.auction_id).slice(0, 3))
        : Promise.resolve([]),
    `similar-${product?.categoryId ?? ''}-${auction?.auction_id ?? ''}`,
  )

  if (data.loading) {
    return (
      <LunaLayout title="Chi tiết đấu giá">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:px-12" aria-busy="true" aria-label="Đang tải">
          <div className="h-[32rem] motion-safe:animate-pulse rounded-luna border border-luna-line bg-luna-elevated/50" />
          <div className="h-[32rem] motion-safe:animate-pulse rounded-luna border border-luna-line bg-luna-elevated/50" />
        </div>
      </LunaLayout>
    )
  }

  if (!auction) {
    return (
      <LunaLayout title="Không tìm thấy phiên">
        <LunaSection>
          <EmptyBlock icon="search_off" title="Không tìm thấy phiên đấu giá" text="Phiên có thể đã bị gỡ, chưa được công bố hoặc đường dẫn không đúng.">
            <Link to="/dau-gia" className="rounded-full bg-luna-primary px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-on-primary">Xem các phiên khác</Link>
          </EmptyBlock>
        </LunaSection>
      </LunaLayout>
    )
  }

  const live = auction.status === 'ACTIVE'
  const upcoming = auction.status === 'SCHEDULED'
  const msLeft = new Date(auction.end_time).getTime() - now
  const urgent = live && msLeft > 0 && msLeft < 10 * 60_000
  const images = product?.images?.length ? product.images : [{ url: '', caption: name }]
  const current = images[Math.min(shot, images.length - 1)]
  const lot = auction.lot_number ? `LOT-${auction.lot_number}` : auction.auction_id
  const enterHref = `/auction/${encodeURIComponent(auction.auction_id)}`

  return (
    <LunaLayout title={name}>
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 pt-8 lg:px-12">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <Breadcrumb items={[
            { label: 'Trang chủ', to: '/' },
            { label: 'Đấu giá', to: '/dau-gia' },
            ...(product ? [{ label: categoryName, to: `/danh-muc/${encodeURIComponent(product.categoryId)}` }] : []),
            { label: name },
          ]} />
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-wider">
            <span className="luna-num rounded-full border border-luna-line bg-luna-card px-3 py-1 text-luna-body">Mã lô: {lot}</span>
            {auction.service_type === 'PREMIUM' && <PremiumBadge size="md" />}
            {auction.vault_location && <span className="rounded-full border border-luna-primary/40 px-3 py-1 text-luna-primary"><Icon name="workspace_premium" className="mr-1 align-[-3px] text-sm" />{auction.vault_location}</span>}
            <span className={`rounded-full px-3 py-1 ${live ? 'bg-luna-danger/20 text-luna-danger' : 'bg-luna-elevated text-luna-body'}`}>{STATUS_LABEL[auction.status] ?? auction.status}</span>
          </div>
        </div>
      </div>

      <section className="mx-auto grid max-w-7xl gap-8 px-6 py-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:px-12">
        {/* Cột trái: ảnh + hồ sơ */}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="relative aspect-[4/3] overflow-hidden rounded-luna border border-luna-line bg-luna-card">
            <FallbackImg src={current.url || null} categoryName={categoryName} alt={current.caption || name} />
            <div className="absolute left-4 top-4 flex gap-2">
              <span className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${live ? 'bg-luna-danger/90 text-luna-text' : 'bg-luna-elevated/90 text-luna-body'}`}>● {STATUS_LABEL[auction.status] ?? auction.status}</span>
            </div>
            <span className="absolute bottom-4 right-4 flex items-center gap-1 rounded-full bg-luna-surface/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-luna-primary backdrop-blur">
              <Icon name="verified" className="text-sm" />Hình ảnh thẩm định thực tế
            </span>
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-2">
              {images.slice(0, 10).map((img, i) => (
                <button key={`${img.url}-${i}`} type="button" onClick={() => setShot(i)} aria-label={`Xem ảnh ${i + 1}`} aria-pressed={i === shot}
                  className={`aspect-square overflow-hidden rounded-luna-sm border-2 transition-colors ${i === shot ? 'border-luna-primary' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                  <FallbackImg src={img.url} categoryName={categoryName} alt="" />
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-3 rounded-luna border border-luna-line bg-luna-card p-5">
            <Icon name="security" className="text-2xl text-luna-primary" />
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-luna-text">
                Hồ sơ đã kiểm duyệt <span className="rounded-full bg-luna-primary/15 px-2 py-0.5 text-[10px] text-luna-primary">Luna Cyana</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-luna-body">
                Hình ảnh và hồ sơ của lô đã qua bộ phận kiểm duyệt; bộ phận đấu giá thẩm định giá trước khi xếp lịch phiên.
              </p>
            </div>
          </div>

          <div className="rounded-luna border border-luna-line bg-luna-elevated/50">
            <div role="tablist" aria-label="Thông tin lô" className="flex overflow-x-auto border-b border-luna-line">
              {([['desc', 'menu_book', 'Mô tả kiệt tác'], ['cond', 'verified_user', 'Tình trạng & Thẻ'], ['lot', 'gavel', 'Thông tin phiên']] as const).map(([k, i, l]) => (
                <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-5 py-3.5 text-sm font-semibold transition-colors ${tab === k ? 'border-luna-primary text-luna-primary' : 'border-transparent text-luna-body hover:text-luna-text'}`}>
                  <Icon name={i} className="text-lg" />{l}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="p-6">
              {tab === 'desc' && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-2xl font-bold text-luna-text">{name}</h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-luna-body">{product?.description || 'Người bán chưa cung cấp mô tả chi tiết cho lô này.'}</p>
                  {product?.brand && <p className="text-sm text-luna-text">Thương hiệu: <strong className="text-luna-primary">{product.brand}</strong></p>}
                </div>
              )}
              {tab === 'cond' && (
                <div className="flex flex-col gap-3">
                  <p className="flex items-start gap-2 text-sm text-luna-body">
                    <Icon name="check_circle" className="text-lg text-luna-primary" />
                    {product?.conditionNote || 'Báo cáo tình trạng chi tiết sẽ được cung cấp cho người tham gia sau khi đăng ký đặt cọc.'}
                  </p>
                  <p className="text-xs text-luna-body">Danh mục: <span className="text-luna-text">{categoryName || '—'}</span></p>
                </div>
              )}
              {tab === 'lot' && (
                <dl className="grid gap-4 sm:grid-cols-2">
                  {[
                    ['Thời gian mở phiên', startText(auction.start_time)],
                    ['Thời điểm đóng dự kiến', `${startText(auction.end_time)} · Gia hạn chống phút chót 3 phút`],
                    ['Tên phiên', auction.auction_name || '—'],
                    ['Nơi lưu giữ', auction.vault_location || 'Người bán tự bảo quản (Online Auction)'],
                    ['Đã gia hạn', `${auction.extended_minutes ?? 0} phút`],
                    ['Mã phiên', auction.auction_id],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-luna-sm border border-luna-line bg-luna-card p-4">
                      <dt className="text-[11px] uppercase tracking-wider text-luna-body">{k}</dt>
                      <dd className="mt-1 text-sm font-semibold text-luna-text">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </div>
        </div>

        {/* Cột phải: bảng điều khiển phiên */}
        <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
          <div className="flex flex-col gap-5 rounded-luna border border-luna-line bg-luna-elevated/80 p-6 shadow-2xl">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">{categoryArt(categoryName).tag}</span>
              <h1 className="mt-1 text-3xl font-bold text-luna-text">{name}</h1>
              <p className="mt-1 text-sm text-luna-body">{[product?.brand, `Lô ${lot}`].filter(Boolean).join(' • ')}</p>
            </div>

            {live && <Countdown target={auction.end_time} now={now} label="Thời gian còn lại của phiên" />}
            {upcoming && <Countdown target={auction.start_time} now={now} label="Phiên sẽ mở sau" />}
            {!live && !upcoming && (
              <p className="rounded-luna-sm border border-luna-line bg-luna-surface p-4 text-center text-sm text-luna-body">
                Phiên đã {auction.status === 'CANCELLED' ? 'huỷ' : 'kết thúc'} lúc {startText(auction.end_time)}.
              </p>
            )}

            {urgent && (
              <p className="flex gap-2 rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 p-3 text-xs text-luna-text">
                <Icon name="notification_important" className="text-lg text-luna-primary" />
                Phiên đang trong 10 phút cuối: mỗi lượt đặt giá hợp lệ sẽ tự động kéo dài thêm 3 phút để đảm bảo cạnh tranh công bằng (cơ chế chống phút chót).
              </p>
            )}

            <div className="rounded-luna-sm border border-luna-primary/30 bg-luna-surface p-4">
              <span className="text-xs uppercase tracking-wider text-luna-body">{live ? 'Giá hiện tại' : upcoming ? 'Giá khởi điểm' : 'Giá cuối phiên'}</span>
              <p className="luna-num mt-1 text-3xl font-bold text-luna-primary">{money(upcoming ? auction.starting_price : auction.current_price)}</p>
            </div>

            <dl className="flex flex-col gap-2 text-sm">
              {[
                ['Giá khởi điểm', money(auction.starting_price)],
                ['Bước giá quy định', `${money(auction.bid_increment)}${incrementPercent(auction.bid_increment, auction.starting_price) ? ` (${incrementPercent(auction.bid_increment, auction.starting_price)})` : ''}`],
                ['Tiền cọc tham gia', `${money(depositFor(auction.starting_price))} (10% giá khởi điểm)`],
                ['Giá sàn (Reserve)', 'Bảo mật'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3 border-b border-luna-line/50 pb-2">
                  <dt className="text-luna-body">{k}:</dt>
                  <dd className="luna-num text-right font-semibold text-luna-text">{v}</dd>
                </div>
              ))}
            </dl>

            {(live || upcoming) && (
              isBuyer ? (
                <Link to={enterHref} className="flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-luna-primary to-luna-teal py-3.5 text-sm font-bold uppercase tracking-wider text-luna-on-primary shadow-[0_0_20px_rgb(116_220_229/0.35)]">
                  <Icon name="gavel" className="text-xl" />Vào phòng đấu giá
                </Link>
              ) : (
                <>
                  <p className="flex gap-2 rounded-luna-sm border border-luna-line bg-luna-card p-3 text-xs text-luna-body">
                    <Icon name="account_circle" className="text-lg text-luna-primary" />
                    Bạn đang xem với tư cách khách. Vui lòng đăng nhập và nạp cọc để kích hoạt quyền trả giá.
                  </p>
                  <Link to="/login" state={{ from: enterHref }} className="flex w-full items-center justify-center gap-2 rounded-full bg-linear-to-r from-luna-primary to-luna-teal py-3.5 text-sm font-bold uppercase tracking-wider text-luna-on-primary shadow-[0_0_20px_rgb(116_220_229/0.35)]">
                    <Icon name="lock_open" className="text-xl" />Đăng nhập để đặt cọc
                  </Link>
                </>
              )
            )}
            <p className="text-center text-[11px] text-luna-body">Cọc 10% giá khởi điểm • Hoàn 100% tiền cọc nếu không trúng đấu giá</p>
          </div>

          <div className="rounded-luna border border-luna-line bg-luna-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-sans text-base font-bold text-luna-text"><Icon name="history" className="text-lg text-luna-primary" />Lịch sử đặt giá</h2>
              <span className="text-[11px] uppercase tracking-wider text-luna-body">Ẩn danh bảo mật</span>
            </div>
            <div className="mt-4 flex flex-col items-center gap-3 rounded-luna-sm border border-dashed border-luna-line px-4 py-6 text-center">
              <Icon name="lock" className="text-3xl text-luna-muted" />
              <p className="text-sm text-luna-body">Lịch sử đặt giá và danh sách người tham gia chỉ hiển thị cho hội viên đã đăng nhập.</p>
              <Link to={isBuyer ? enterHref : '/login'} className="text-xs font-bold uppercase tracking-wider text-luna-primary hover:underline">
                {isBuyer ? 'Xem trong phòng đấu giá' : 'Đăng nhập để xem'} ›
              </Link>
            </div>
          </div>
        </aside>
      </section>

      {/* Cửa hàng của người bán: Buyer mở trang shop trong khung Buyer */}
      <div className="mx-auto max-w-7xl px-6 pb-8 lg:px-12">
        <ShopCard sellerId={auction.seller_id} buyer={isBuyer} />
      </div>

      <LunaSection tone="abyss">
        <SectionHeading center eyebrow="Bộ quy chuẩn pháp lý" title="Quy định Phiên Đấu Giá Luna Cyana"
          desc="Minh bạch chuẩn mực quốc tế, bảo vệ quyền lợi tối cao cho cả chủ nhân và nhà sưu tập tham gia." />
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {RULES.map((r) => (
            <li key={r.title} className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-card p-6">
              <Icon name={r.icon} className="text-3xl text-luna-primary" />
              <h3 className="text-lg font-bold text-luna-text">{r.title}</h3>
              <p className="text-sm leading-relaxed text-luna-body">{r.body}</p>
            </li>
          ))}
        </ul>
      </LunaSection>

      {(similar.data?.length ?? 0) > 0 && (
        <LunaSection>
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeading eyebrow={`Cùng phân khúc ${categoryName}`} title="Các Phiên Đang Diễn Ra Tương Tự" />
            <Link to={product ? `/dau-gia?danh-muc=${encodeURIComponent(product.categoryId)}` : '/dau-gia'} className="inline-flex items-center gap-1 text-sm font-semibold text-luna-primary hover:text-luna-primary-soft">
              Khám phá toàn bộ sàn <Icon name="arrow_forward" className="text-lg" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {similar.data!.map((l) => <AuctionCard key={l.auction_id} lot={l} now={now} />)}
          </div>
        </LunaSection>
      )}
    </LunaLayout>
  )
}
