import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { AuctionCard, CardSkeletons, ProductCard } from '../../components/guest/LunaCards'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { sortByDesignOrder } from '../../components/guest/lunaHomeData'
import { Breadcrumb, EmptyBlock } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { useNow } from '../../hooks/useNow'
import { liveAuctionService } from '../../services/liveAuctionService'
import { sellerPublicService } from '../../services/sellerPublicService'
import { formatCount } from '../../utils/format'

const viDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })
const formatShortDate = (iso: string) => viDate.format(new Date(iso))

type Tab = 'auctions' | 'products' | 'reviews'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value.toFixed(1)} trên 5 sao`} className="inline-flex text-luna-primary">
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" className={`text-sm! ${value >= n - 0.25 ? '' : 'opacity-25'}`} />
      ))}
    </span>
  )
}

const TRUST = [
  { icon: 'fact_check', title: 'Kiểm duyệt trước khi lên sàn', body: 'Mọi hiện vật của người bán đều qua bộ phận kiểm duyệt đối chiếu ảnh, mô tả và giấy tờ trước khi niêm yết.' },
  { icon: 'warehouse', title: 'Lưu kho với ký gửi Premium', body: 'Hiện vật ký gửi Premium được niêm phong, chụp ảnh và lưu tại kho Luna Cyana đến khi giao cho người thắng.' },
  { icon: 'gpp_good', title: 'Chống tự đẩy giá', body: 'Người bán không được đặt giá trên phiên của chính mình; tài khoản vi phạm bị khoá và trừ điểm uy tín.' },
]

/** Hồ sơ công khai của người bán: uy tín, phiên đang chạy, sản phẩm Mua ngay và đánh giá từ người mua. */
export function SellerProfilePage() {
  const { sellerId = '' } = useParams()
  const now = useNow(1000)
  const [tab, setTab] = useState<Tab>('auctions')
  const [copied, setCopied] = useState(false)
  const profile = useAsync(() => sellerPublicService.getSellerProfile(sellerId), `seller-${sellerId}`)
  const categories = useAsync(() => liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)), 'cats')
  const catName = (id: string) => categories.data?.find((c) => c.categoryId === id)?.categoryName ?? ''
  const s = profile.data
  const grid = 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3'

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (profile.error && !s) {
    return (
      <LunaLayout title="Hồ sơ người bán">
        <section className="mx-auto max-w-7xl px-6 py-16 lg:px-12">
          <EmptyBlock icon="person_off" title="Không tìm thấy người bán" text="Hồ sơ có thể đã bị ẩn hoặc đường dẫn không đúng." />
        </section>
      </LunaLayout>
    )
  }

  const stats = s
    ? [
        { label: 'Ngày tham gia', value: formatShortDate(s.member_since), note: null },
        { label: 'Điểm uy tín', value: s.reputation_score != null ? `${s.reputation_score}/100` : '—', note: null, cyan: true },
        { label: 'Đã ký gửi', value: formatCount(s.consigned_count), note: 'hiện vật' },
        { label: 'Đang niêm yết', value: formatCount(s.auctions.length + s.products.length), note: `${s.auctions.length} đấu giá · ${s.products.length} mua ngay`, cyan: true },
        { label: 'Tỷ lệ bán thành công', value: s.sell_through_rate != null ? `${(s.sell_through_rate * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—', note: null },
        { label: 'Đánh giá', value: s.rating != null ? s.rating.toFixed(1) : '—', note: `${formatCount(s.review_count)} lượt`, stars: s.rating ?? undefined },
      ]
    : []
  const tabs: { key: Tab; label: string; icon: string; count: number }[] = s
    ? [
        { key: 'auctions', label: 'Đấu giá đang mở', icon: 'gavel', count: s.auctions.length },
        { key: 'products', label: 'Mua trên sàn', icon: 'shopping_bag', count: s.products.length },
        { key: 'reviews', label: 'Đánh giá', icon: 'reviews', count: s.review_count },
      ]
    : []

  return (
    <LunaLayout title={s ? `Người bán: ${s.name}` : 'Hồ sơ người bán'}>
      <section className="relative w-full overflow-hidden bg-luna-bg px-6 pb-10 pt-8 lg:px-12">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgb(116_220_229/0.14),transparent_60%)]" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-6">
          <Breadcrumb items={[{ label: 'Trang chủ', to: '/' }, { label: 'Đấu giá', to: '/dau-gia' }, { label: s ? s.name : 'Hồ sơ người bán' }]} />
          {!s ? (
            <div className="h-64 animate-pulse rounded-luna bg-luna-card" />
          ) : (
            <div className="flex flex-col gap-6 rounded-luna border border-luna-line bg-luna-card/80 p-6">
              <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
                <div className="flex flex-col gap-4 sm:flex-row sm:gap-5">
                  <div className="relative shrink-0 self-start">
                    {s.avatar_url ? (
                      <img src={s.avatar_url} alt="" className="size-24 rounded-luna-sm border border-luna-primary/40 object-cover" />
                    ) : (
                      <span aria-hidden className="grid size-24 place-items-center rounded-luna-sm border border-luna-primary/40 bg-luna-surface font-serif text-3xl font-bold text-luna-primary">
                        {initials(s.name)}
                      </span>
                    )}
                    {s.verified && (
                      <span className="absolute -bottom-2 -right-2 grid size-8 place-items-center rounded-full border-2 border-luna-card bg-luna-primary text-luna-on-primary" title="Đã xác minh danh tính">
                        <Icon name="verified" className="text-lg" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h1 className="flex flex-wrap items-center gap-3 font-serif text-3xl font-bold text-luna-text sm:text-4xl">
                      {s.name}
                      {s.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-luna-primary/40 bg-luna-primary/10 px-2.5 py-0.5 font-sans text-xs font-semibold text-luna-primary">
                          <Icon name="verified_user" className="text-sm!" /> Đã xác minh danh tính
                        </span>
                      )}
                    </h1>
                    {s.bio && <p className="mt-3 max-w-3xl text-sm leading-relaxed text-luna-body">{s.bio}</p>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void share()}
                  className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-luna-sm border border-luna-line px-4 text-sm font-semibold text-luna-text hover:border-luna-primary hover:text-luna-primary"
                >
                  <Icon name={copied ? 'check' : 'share'} className="text-lg" /> {copied ? 'Đã sao chép liên kết' : 'Chia sẻ hồ sơ'}
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-luna-sm border border-luna-line bg-luna-line sm:grid-cols-3 lg:grid-cols-6">
                {stats.map((st) => (
                  <div key={st.label} className="bg-luna-surface px-4 py-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">{st.label}</dt>
                    <dd className={`luna-num mt-1 flex items-center gap-1.5 text-xl font-bold ${st.cyan ? 'text-luna-primary' : 'text-luna-text'}`}>
                      {st.value}
                      {st.stars !== undefined && <Stars value={st.stars} />}
                    </dd>
                    {st.note && <dd className="text-xs text-luna-body">{st.note}</dd>}
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pt-10 lg:px-12">
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {TRUST.map((t) => (
            <li key={t.title} className="flex gap-4 rounded-luna border border-luna-line bg-luna-card p-5">
              <Icon name={t.icon} className="text-2xl text-luna-primary" />
              <div>
                <h2 className="text-sm font-bold text-luna-text">{t.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-luna-body">{t.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-10 lg:px-12">
        <div role="tablist" aria-label="Nội dung hồ sơ" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                tab === t.key ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'
              }`}
            >
              <Icon name={t.icon} className="text-base" />
              {t.label}
              <span className="luna-num rounded-full bg-black/15 px-2 text-xs">{formatCount(t.count)}</span>
            </button>
          ))}
        </div>

        {!s ? (
          <CardSkeletons count={3} cls="h-[28rem]" grid={grid} />
        ) : tab === 'auctions' ? (
          s.auctions.length ? (
            <ul className={grid}>
              {s.auctions.map((lot) => (
                <li key={lot.auction_id}>
                  <AuctionCard lot={lot} now={now} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyBlock icon="gavel" title="Chưa có phiên đang mở" text="Người bán chưa có phiên đấu giá đang diễn ra hoặc sắp diễn ra." />
          )
        ) : tab === 'products' ? (
          s.products.length ? (
            <ul className={grid}>
              {s.products.map((p) => (
                <li key={p.productId}>
                  <ProductCard product={p} categoryName={catName(p.categoryId)} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyBlock icon="storefront" title="Chưa có sản phẩm Mua trên sàn" text="Người bán chưa niêm yết sản phẩm giá cố định." />
          )
        ) : s.reviews.length ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <div className="flex h-fit flex-col items-start gap-2 rounded-luna border border-luna-line bg-luna-card p-6">
              <p className="luna-num text-5xl font-bold text-luna-primary">{s.rating?.toFixed(1) ?? '—'}</p>
              {s.rating != null && <Stars value={s.rating} />}
              <p className="text-sm text-luna-body">{formatCount(s.review_count)} đánh giá từ người mua đã nhận hàng</p>
            </div>
            <ul className="flex flex-col gap-4">
              {s.reviews.map((r, i) => (
                <li key={i} className="rounded-luna border border-luna-line bg-luna-card p-5">
                  <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-luna-body">
                    <span className="font-semibold text-luna-text">{r.reviewer}</span>
                    <span>{formatShortDate(r.date)}</span>
                  </p>
                  <div className="mt-2">
                    <Stars value={r.rating} />
                  </div>
                  <p className="mt-2 text-sm italic leading-relaxed text-luna-text">“{r.comment}”</p>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <EmptyBlock icon="reviews" title="Chưa có đánh giá" text="Đánh giá chỉ được gửi bởi người mua đã nhận hàng từ người bán này." />
        )}
      </section>
    </LunaLayout>
  )
}
