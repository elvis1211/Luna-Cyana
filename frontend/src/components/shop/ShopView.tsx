import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../common/Icon'
import { Pager } from '../buyer/BuyerUi'
import { AuctionCard, CardSkeletons, ProductCard } from '../guest/LunaCards'
import { EmptyBlock } from '../guest/LunaUi'
import { sortByDesignOrder } from '../guest/lunaHomeData'
import { useAsync } from '../guest/useAsync'
import { useNow } from '../../hooks/useNow'
import { useWatchToggle } from '../buyer/useWatchToggle'
import { liveAuctionService } from '../../services/liveAuctionService'
import { productService } from '../../services/productService'
import { sellerPublicService } from '../../services/sellerPublicService'
import { formatAddedDate, formatCount } from '../../utils/format'
import type { AuctionSort, AuctionTab } from '../../types/liveAuction'
import type { ProductListParams } from '../../types/product'
import type { PublicSellerProfile } from '../../types/sellerPublic'
import { initials, memberFor, ratingText } from './shopData'

const PAGE_SIZE = 12

type ShopTab = 'san-pham' | 'dau-gia' | 'danh-gia'

const PRODUCT_SORTS: { key: string; label: string; sortBy: ProductListParams['sortBy']; order: ProductListParams['order'] }[] = [
  { key: '', label: 'Mới nhất', sortBy: 'createdAt', order: 'desc' },
  { key: 'gia-tang', label: 'Giá thấp → cao', sortBy: 'price', order: 'asc' },
  { key: 'gia-giam', label: 'Giá cao → thấp', sortBy: 'price', order: 'desc' },
]

const AUCTION_STATES: { key: string; label: string; tab?: AuctionTab }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'dang-dien-ra', label: 'Đang diễn ra', tab: 'LIVE_NOW' },
  { key: 'sap-dien-ra', label: 'Sắp diễn ra', tab: 'UPCOMING' },
  { key: 'da-ket-thuc', label: 'Đã kết thúc', tab: 'ENDED' },
]

const AUCTION_SORTS: { key: string; label: string; sort: AuctionSort }[] = [
  { key: '', label: 'Sắp kết thúc', sort: 'ENDING_SOONEST' },
  { key: 'moi', label: 'Mới đăng', sort: 'NEWLY_LISTED' },
  { key: 'gia-tang', label: 'Giá thấp → cao', sort: 'PRICE_ASC' },
  { key: 'gia-giam', label: 'Giá cao → thấp', sort: 'PRICE_DESC' },
]

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value.toFixed(1)} trên 5 sao`} className="inline-flex text-luna-primary">
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" className={`text-sm! ${value >= n - 0.25 ? '' : 'opacity-25'}`} />
      ))}
    </span>
  )
}

const pill = (active: boolean) =>
  `whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${active ? 'border-luna-primary bg-luna-primary text-luna-on-primary' : 'border-luna-line bg-luna-card text-luna-body hover:text-luna-primary'}`

/**
 * Trang cửa hàng của người bán (tham khảo bố cục shop Shopee): đầu trang có ảnh, tên, số liệu; thanh tab
 * Sản phẩm Mua trên sàn / Phiên đấu giá / Đánh giá; mỗi tab có tìm trong shop, sắp xếp và phân trang.
 * Dùng chung cho trang khách (/nguoi-ban/:id) và trang Buyer (/buyer/cua-hang/:id): buyer = true thì link
 * sản phẩm / phiên mở trang trong khung Buyer.
 */
export function ShopView({ sellerId, buyer }: { sellerId: string; buyer: boolean }) {
  const [params, setParams] = useSearchParams()
  const tab = (['san-pham', 'dau-gia', 'danh-gia'] as const).find((t) => t === params.get('tab')) ?? 'san-pham'
  const keyword = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const [draft, setDraft] = useState(keyword)
  const [copied, setCopied] = useState(false)

  const update = (patch: Record<string, string | null>, keepPage = false) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      if (!keepPage) next.delete('trang')
      return next
    }, { replace: true })
  }

  // Tìm trong shop: chờ gõ xong mới lọc
  useEffect(() => {
    const t = setTimeout(() => {
      const k = draft.trim()
      if (k !== keyword) update({ q: k || null })
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, keyword])

  const profile = useAsync(() => sellerPublicService.getSellerProfile(sellerId), `shop-${sellerId}`)
  const s = profile.data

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
    return <EmptyBlock icon="person_off" title="Không tìm thấy cửa hàng" text="Cửa hàng có thể đã ngừng hoạt động hoặc đường dẫn không đúng." />
  }

  const stats = s
    ? [
        { icon: 'storefront', label: 'Sản phẩm', value: formatCount(s.product_count) },
        { icon: 'gavel', label: 'Phiên đấu giá', value: formatCount(s.auction_count) },
        { icon: 'star', label: 'Đánh giá', value: s.review_count ? `${ratingText(s.rating)} (${formatCount(s.review_count)} đánh giá)` : 'Chưa có' },
        { icon: 'workspace_premium', label: 'Điểm uy tín', value: s.reputation_score != null ? `${s.reputation_score}/100` : '—' },
        { icon: 'local_shipping', label: 'Đơn giao thành công', value: formatCount(s.completed_sales) },
        { icon: 'emoji_events', label: 'Tỷ lệ phiên có người thắng', value: s.sell_through_rate != null ? `${Math.round(s.sell_through_rate * 100)}%` : '—' },
        { icon: 'calendar_month', label: 'Tham gia', value: `${memberFor(s.member_since)} trước` },
      ]
    : []

  const tabs: { key: ShopTab; label: string; count?: number }[] = [
    { key: 'san-pham', label: 'Mua trên sàn', count: s?.product_count },
    { key: 'dau-gia', label: 'Đấu giá', count: s?.auction_count },
    { key: 'danh-gia', label: 'Đánh giá', count: s?.review_count },
  ]

  return (
    <div className="flex flex-col gap-6">
      {/* Đầu trang cửa hàng */}
      <section className="grid gap-6 overflow-hidden rounded-luna border border-luna-line bg-luna-card/80 p-5 sm:p-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="relative flex flex-col justify-between gap-4 overflow-hidden rounded-luna-sm border border-luna-primary/30 bg-linear-to-br from-luna-elevated via-luna-surface to-luna-bg p-5">
          <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-luna-primary/15 blur-2xl" aria-hidden="true" />
          <div className="relative flex items-center gap-4">
            {s?.avatar_url ? (
              <img src={s.avatar_url} alt="" className="size-20 shrink-0 rounded-full border-2 border-luna-primary/60 object-cover" />
            ) : (
              <span aria-hidden className="grid size-20 shrink-0 place-items-center rounded-full border-2 border-luna-primary/60 bg-luna-surface font-serif text-2xl font-bold text-luna-primary">
                {s ? initials(s.name) : ''}
              </span>
            )}
            <div className="min-w-0">
              {s ? <h1 className="font-serif text-2xl font-bold text-luna-text [overflow-wrap:anywhere]">{s.name}</h1> : <span className="block h-7 w-40 rounded bg-luna-card motion-safe:animate-pulse" />}
              <p className="mt-1 text-xs text-luna-body">Người bán trên Luna Cyana</p>
              {s?.rating != null && (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-luna-body"><Stars value={Number(s.rating)} /><span className="luna-num">{ratingText(s.rating)}</span></p>
              )}
            </div>
          </div>
          <button type="button" onClick={() => void share()}
            className="relative inline-flex min-h-9 items-center justify-center gap-2 rounded-luna-sm border border-luna-line px-4 text-xs font-semibold text-luna-text hover:border-luna-primary hover:text-luna-primary">
            <Icon name={copied ? 'check' : 'share'} className="text-base" />{copied ? 'Đã sao chép liên kết' : 'Chia sẻ cửa hàng'}
          </button>
        </div>
        <dl className="grid content-center gap-x-8 gap-y-4 sm:grid-cols-2">
          {s
            ? stats.map((st) => (
                <div key={st.label} className="flex items-center gap-2 text-sm">
                  <Icon name={st.icon} className="text-lg text-luna-muted" />
                  <dt className="text-luna-body">{st.label}:</dt>
                  <dd className="luna-num font-semibold text-luna-primary">{st.value}</dd>
                </div>
              ))
            : Array.from({ length: 6 }, (_, i) => <span key={i} className="h-5 rounded bg-luna-elevated motion-safe:animate-pulse" />)}
        </dl>
      </section>

      {/* Thanh tab */}
      <div role="tablist" aria-label="Nội dung cửa hàng" className="flex gap-1 overflow-x-auto border-b border-luna-line">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key}
            onClick={() => { setDraft(''); update({ tab: t.key === 'san-pham' ? null : t.key, q: null, 'sap-xep': null, 'trang-thai': null }) }}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${tab === t.key ? 'border-luna-primary text-luna-primary' : 'border-transparent text-luna-body hover:text-luna-text'}`}>
            {t.label}
            {t.count != null && <span className="luna-num rounded-full bg-luna-elevated px-2 text-xs">{formatCount(t.count)}</span>}
          </button>
        ))}
      </div>

      {tab === 'danh-gia' ? (
        <Reviews s={s} />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative sm:w-72">
              <span className="sr-only">Tìm trong cửa hàng</span>
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
              <input type="search" placeholder="Tìm trong cửa hàng…" value={draft} onChange={(e) => setDraft(e.target.value)}
                className="h-10 w-full rounded-full border border-luna-line bg-luna-card pl-9 pr-4 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary focus:outline-none" />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-luna-body">Sắp xếp theo</span>
              {(tab === 'san-pham' ? PRODUCT_SORTS : AUCTION_SORTS).map((o) => (
                <button key={o.key || 'macdinh'} type="button" aria-pressed={(params.get('sap-xep') ?? '') === o.key}
                  onClick={() => update({ 'sap-xep': o.key || null })} className={pill((params.get('sap-xep') ?? '') === o.key)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          {tab === 'san-pham' ? (
            <ShopProducts sellerId={sellerId} buyer={buyer} keyword={keyword} page={page} sortKey={params.get('sap-xep') ?? ''} onPage={(p) => update({ trang: String(p) }, true)} />
          ) : (
            <ShopAuctions sellerId={sellerId} buyer={buyer} keyword={keyword} page={page} sortKey={params.get('sap-xep') ?? ''}
              stateKey={params.get('trang-thai') ?? ''} onState={(k) => update({ 'trang-thai': k || null })} onPage={(p) => update({ trang: String(p) }, true)} />
          )}
        </>
      )}
    </div>
  )
}

const GRID = 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'

function ShopProducts({ sellerId, buyer, keyword, page, sortKey, onPage }: {
  sellerId: string; buyer: boolean; keyword: string; page: number; sortKey: string; onPage: (p: number) => void
}) {
  const sort = PRODUCT_SORTS.find((o) => o.key === sortKey) ?? PRODUCT_SORTS[0]
  const query: ProductListParams = { sellerId, keyword: keyword || undefined, sortBy: sort.sortBy, order: sort.order, page, size: PAGE_SIZE }
  const list = useAsync(() => productService.list(query), JSON.stringify(query))
  const categories = useAsync(() => liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)), 'cats')
  const catName = (id: string) => categories.data?.find((c) => c.categoryId === id)?.categoryName ?? ''
  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0

  if (list.loading && !list.data) return <CardSkeletons count={4} cls="h-[26rem]" grid={GRID} />
  if (list.error) return <EmptyBlock icon="cloud_off" title="Chưa tải được sản phẩm" text={list.error} />
  if (!items.length) {
    return <EmptyBlock icon="storefront" title={keyword ? 'Không có sản phẩm phù hợp' : 'Cửa hàng chưa có sản phẩm Mua trên sàn'} text={keyword ? 'Thử từ khoá khác.' : 'Sản phẩm giá cố định của người bán sẽ hiện ở đây khi được kiểm duyệt.'} />
  }
  return (
    <>
      <div className={`${GRID} transition-opacity ${list.loading ? 'pointer-events-none opacity-50' : ''}`}>
        {items.map((p) => (
          <ProductCard key={p.productId} product={p} categoryName={catName(p.categoryId)}
            href={buyer ? `/buyer/mua-tren-san/${encodeURIComponent(p.productId)}` : undefined} />
        ))}
      </div>
      <Pager page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} shown={items.length} size={PAGE_SIZE} unit="sản phẩm" onChange={onPage} />
    </>
  )
}

function ShopAuctions({ sellerId, buyer, keyword, page, sortKey, stateKey, onState, onPage }: {
  sellerId: string; buyer: boolean; keyword: string; page: number; sortKey: string; stateKey: string
  onState: (k: string) => void; onPage: (p: number) => void
}) {
  const now = useNow(1000)
  const watch = useWatchToggle()
  const sort = AUCTION_SORTS.find((o) => o.key === sortKey) ?? AUCTION_SORTS[0]
  const state = AUCTION_STATES.find((o) => o.key === stateKey) ?? AUCTION_STATES[0]
  const query = { seller_id: sellerId, keyword: keyword || undefined, tab: state.tab, sort: sort.sort, page, page_size: PAGE_SIZE }
  const list = useAsync(() => liveAuctionService.list(query), JSON.stringify(query))
  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0

  return (
    <>
      <div role="group" aria-label="Trạng thái phiên" className="flex flex-wrap gap-2">
        {AUCTION_STATES.map((o) => (
          <button key={o.key || 'tat-ca'} type="button" aria-pressed={state.key === o.key} onClick={() => onState(o.key)} className={pill(state.key === o.key)}>{o.label}</button>
        ))}
      </div>
      {list.loading && !list.data ? (
        <CardSkeletons count={4} cls="h-[28rem]" grid={GRID} />
      ) : list.error ? (
        <EmptyBlock icon="cloud_off" title="Chưa tải được phiên đấu giá" text={list.error} />
      ) : !items.length ? (
        <EmptyBlock icon="gavel" title="Không có phiên phù hợp" text={keyword || state.tab ? 'Thử trạng thái hoặc từ khoá khác.' : 'Người bán chưa có phiên đấu giá công khai.'} />
      ) : (
        <>
          <div className={`${GRID} transition-opacity ${list.loading ? 'pointer-events-none opacity-50' : ''}`}>
            {items.map((lot) => (
              <AuctionCard key={lot.auction_id} lot={lot} now={now} href={buyer ? `/auction/${encodeURIComponent(lot.auction_id)}` : undefined}
                watch={buyer ? watch(lot) : undefined} />
            ))}
          </div>
          <Pager page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} shown={items.length} size={PAGE_SIZE} unit="phiên" onChange={onPage} />
        </>
      )}
    </>
  )
}

function Reviews({ s }: { s: PublicSellerProfile | null }) {
  if (!s) return <CardSkeletons count={2} cls="h-32" grid="grid gap-4" />
  if (!s.reviews.length) {
    return <EmptyBlock icon="reviews" title="Chưa có đánh giá" text="Đánh giá chỉ được gửi bởi người mua đã nhận hàng từ cửa hàng này." />
  }
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="flex h-fit flex-col items-start gap-2 rounded-luna border border-luna-line bg-luna-card p-6">
        <p className="luna-num text-5xl font-bold text-luna-primary">{ratingText(s.rating)}</p>
        {s.rating != null && <Stars value={Number(s.rating)} />}
        <p className="text-sm text-luna-body">{formatCount(s.review_count)} đánh giá từ người mua đã nhận hàng</p>
      </div>
      <ul className="flex flex-col gap-4">
        {s.reviews.map((r, i) => (
          <li key={i} className="rounded-luna border border-luna-line bg-luna-card p-5">
            <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-luna-body">
              <span className="font-semibold text-luna-text">{r.reviewer}</span>
              <span>{formatAddedDate(r.date)}</span>
            </p>
            <div className="mt-2"><Stars value={r.rating} /></div>
            {r.comment && <p className="mt-2 text-sm leading-relaxed text-luna-text">{r.comment}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}
