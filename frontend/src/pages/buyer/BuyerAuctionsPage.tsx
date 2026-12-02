import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Chip, PageHeader, Pager, Select } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls } from '../../components/buyer/buyerStyles'
import { AuctionCard, CardSkeletons } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { CONDITION_LABEL, money } from '../../components/guest/lunaFormat'
import { sortByDesignOrder } from '../../components/guest/lunaHomeData'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { useNow } from '../../hooks/useNow'
import { liveAuctionService } from '../../services/liveAuctionService'
import { getErrorMessage } from '../../services/apiError'
import type { AuctionSort, AuctionTab, AuctionTabCounts, LiveAuctionFilters, LotCondition } from '../../types/liveAuction'
import { AuctionKindToggle } from '../../components/guest/AuctionKind'
import { KIND_PARAM } from '../../components/guest/auctionKindData'

const PAGE_SIZE = 12

const TABS: { key: string; tab: AuctionTab; label: string; count: keyof AuctionTabCounts; hot?: boolean }[] = [
  { key: 'dang-dien-ra', tab: 'LIVE_NOW', label: 'Đang diễn ra', count: 'live_now' },
  { key: 'sap-ket-thuc', tab: 'ENDING_SOON', label: 'Sắp kết thúc', count: 'ending_soon', hot: true },
  { key: 'sap-dien-ra', tab: 'UPCOMING', label: 'Sắp diễn ra', count: 'upcoming' },
  { key: 'pho-bien', tab: 'MOST_POPULAR', label: 'Phổ biến', count: 'most_popular' },
  { key: 'da-ket-thuc', tab: 'ENDED', label: 'Đã kết thúc', count: 'ended' },
]

const SORTS: { value: AuctionSort; label: string }[] = [
  { value: 'RELEVANCE', label: 'Liên quan nhất' },
  { value: 'ENDING_SOONEST', label: 'Sắp kết thúc trước' },
  { value: 'PRICE_ASC', label: 'Giá hiện tại: thấp đến cao' },
  { value: 'PRICE_DESC', label: 'Giá hiện tại: cao đến thấp' },
  { value: 'MOST_BIDS', label: 'Nhiều lượt đặt giá nhất' },
  { value: 'NEWLY_LISTED', label: 'Mới niêm yết' },
]

/** Khoảng giá định sẵn (VND). Giá trị trên URL dạng "min-max", bỏ trống một đầu nếu không giới hạn */
const PRICE_PRESETS: { value: string; label: string }[] = [
  { value: '-1000000', label: 'Dưới 1 triệu ₫' },
  { value: '1000000-10000000', label: '1 – 10 triệu ₫' },
  { value: '10000000-100000000', label: '10 – 100 triệu ₫' },
  { value: '100000000-', label: 'Trên 100 triệu ₫' },
]

function parsePrice(v: string | null): { min?: number; max?: number } {
  if (!v) return {}
  const [a, b] = v.split('-')
  const num = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : undefined)
  return { min: num(a), max: num(b) }
}
const priceText = ({ min, max }: { min?: number; max?: number }) =>
  min != null && max != null ? `${money(min)} – ${money(max)}` : min != null ? `Từ ${money(min)}` : max != null ? `Đến ${money(max)}` : ''

const CONDITIONS = Object.entries(CONDITION_LABEL) as [LotCondition, string][]

/**
 * Danh sách đấu giá của buyer (Danh_sách_đấu_giá_buyer.html): GET /auction/auction_list, /auction/auction_tabs,
 * /category/category_list, POST/DELETE /watchlist. Bộ lọc nằm trên URL để giữ khi tải lại / quay lại.
 */
export function BuyerAuctionsPage() {
  return (
    <BuyerLayout title="Phiên đấu giá">
      <Auctions />
    </BuyerLayout>
  )
}

function Auctions() {
  const [params, setParams] = useSearchParams()
  const tabDef = TABS.find((t) => t.key === params.get('trang-thai')) ?? TABS[0]
  const keyword = params.get('q') ?? ''
  const category = params.get('danh-muc') ?? ''
  const priceParam = params.get('gia') ?? ''
  const price = parsePrice(priceParam)
  const condition = (CONDITIONS.find(([k]) => k === params.get('tinh-trang'))?.[0] ?? '') as LotCondition | ''
  // Có từ khoá: mặc định "Liên quan nhất" (BM25 + fuzzy ở backend); không có từ khoá thì không hiện lựa chọn này
  const defaultSort: AuctionSort = keyword ? 'RELEVANCE' : 'ENDING_SOONEST'
  const sortOptions = keyword ? SORTS : SORTS.filter((s) => s.value !== 'RELEVANCE')
  const sort = (sortOptions.find((s) => s.value === params.get('sap-xep'))?.value ?? defaultSort) as AuctionSort
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const kind = KIND_PARAM[params.get('loai') ?? ''] ? (params.get('loai') as string) : ''

  const [draft, setDraft] = useState(keyword)
  const [customOpen, setCustomOpen] = useState(false)
  const [custom, setCustom] = useState({ min: '', max: '' })
  const [customError, setCustomError] = useState('')
  const [watchOverrides, setWatchOverrides] = useState<Record<string, boolean>>({})
  const [toast, setToast] = useState('')
  const [tick, setTick] = useState(0)
  const now = useNow()

  /** Đổi tham số trên URL; mọi thay đổi bộ lọc đưa về trang 1 */
  const update = useCallback(
    (patch: Record<string, string | null>, keepPage = false) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        if (!keepPage) next.delete('trang')
        return next
      }, { replace: true })
    },
    [setParams],
  )

  // Debounce ô tìm kiếm 350ms
  useEffect(() => {
    const t = setTimeout(() => {
      const k = draft.trim()
      if (k !== keyword) update({ q: k || null })
    }, 350)
    return () => clearTimeout(t)
  }, [draft, keyword, update])

  const filters: LiveAuctionFilters = {
    keyword: keyword || undefined,
    category_id: category || undefined,
    min_price: price.min,
    max_price: price.max,
    condition: condition || undefined,
    service_type: kind ? KIND_PARAM[kind] : undefined,
  }
  const filtersKey = JSON.stringify(filters)
  const list = useAsync(() => liveAuctionService.list({ ...filters, tab: tabDef.tab, sort, page, page_size: PAGE_SIZE }), `${filtersKey}|${tabDef.tab}|${sort}|${page}|${tick}`)
  const counts = useAsync(() => liveAuctionService.tabCounts(filters), `${filtersKey}|${tick}`)
  const categories = useAsync(() => liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)), 'cats')

  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // Phiên "Sắp diễn ra" đã tới giờ mở mà server chưa chuyển ACTIVE (scheduler quét vài giây/lần) → tải lại sau 3 giây
  const overdue = items.some((i) => i.status === 'SCHEDULED' && Date.parse(i.start_time) <= now)
  useEffect(() => {
    if (!overdue) return
    const t = setTimeout(() => setTick((n) => n + 1), 3000)
    return () => clearTimeout(t)
  }, [overdue, tick])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(t)
  }, [toast])

  // Theo dõi: cập nhật lạc quan, lỗi thì hoàn tác
  const toggleWatch = async (auctionId: string, current: boolean) => {
    setWatchOverrides((o) => ({ ...o, [auctionId]: !current }))
    try {
      if (current) await liveAuctionService.removeFromWatchlist(auctionId)
      else await liveAuctionService.addToWatchlist(auctionId)
      setToast(current ? 'Đã bỏ khỏi danh sách theo dõi.' : 'Đã thêm vào danh sách theo dõi.')
    } catch (err) {
      setWatchOverrides((o) => ({ ...o, [auctionId]: current }))
      setToast(getErrorMessage(err))
    }
  }

  const applyCustom = (e: FormEvent) => {
    e.preventDefault()
    const min = custom.min ? Number(custom.min.replace(/\D/g, '')) : undefined
    const max = custom.max ? Number(custom.max.replace(/\D/g, '')) : undefined
    if (min != null && max != null && min > max) return setCustomError('Giá "Từ" không được lớn hơn giá "Đến".')
    setCustomError('')
    setCustomOpen(false)
    update({ gia: min == null && max == null ? null : `${min ?? ''}-${max ?? ''}` })
  }

  const catName = categories.data?.find((c) => c.categoryId === category)?.categoryName ?? category
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(keyword ? [{ key: 'q', label: `“${keyword}”`, clear: () => { setDraft(''); update({ q: null }) } }] : []),
    ...(category ? [{ key: 'c', label: catName, clear: () => update({ 'danh-muc': null }) }] : []),
    ...(priceParam ? [{ key: 'p', label: priceText(price), clear: () => update({ gia: null }) }] : []),
    ...(condition ? [{ key: 't', label: `Tình trạng: ${CONDITION_LABEL[condition]}`, clear: () => update({ 'tinh-trang': null }) }] : []),
  ]
  const resetAll = () => { setDraft(''); update({ q: null, 'danh-muc': null, gia: null, 'tinh-trang': null, loai: null }) }
  const isPreset = PRICE_PRESETS.some((p) => p.value === priceParam)
  const grid = 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        trail={['Trang chủ', 'Đấu giá trực tiếp']}
        title="Phiên đấu giá"
        text="Khám phá và tham gia các phiên đấu giá đã được thẩm định. Đặt cọc một lần cho mỗi phiên, sau đó đặt giá trực tiếp."
        aside={
          <div className="flex items-center gap-4 rounded-luna border border-luna-line bg-luna-card/80 px-5 py-3">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full rounded-full bg-luna-primary opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2.5 rounded-full bg-luna-primary" />
            </span>
            <div className="text-sm">
              <p className="luna-num text-lg font-bold text-luna-text">{counts.data?.live_now ?? '—'} <span className="text-sm font-medium text-luna-body">phiên đang diễn ra</span></p>
              <p className="luna-num text-xs text-luna-body">{counts.data ? <>{counts.data.ending_soon} sắp kết thúc · {counts.data.upcoming} sắp mở</> : 'Đang tải…'}</p>
            </div>
          </div>
        }
      />

      {/* Bộ lọc */}
      <section aria-label="Bộ lọc phiên đấu giá" className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-card/70 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div className="relative md:col-span-2 xl:col-span-1">
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            <input type="search" aria-label="Tìm phiên đấu giá" placeholder="Tìm tên sản phẩm, thương hiệu, mã lô…" value={draft} onChange={(e) => setDraft(e.target.value)} className={`${inputCls} pl-10`} />
          </div>
          <Select label="Danh mục" value={category} onChange={(v) => update({ 'danh-muc': v || null })}>
            <option value="">Mọi danh mục{categories.data ? ` (${categories.data.length})` : ''}</option>
            {(categories.data ?? []).map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
          </Select>
          <div className="relative">
            <Select
              label="Khoảng giá"
              value={customOpen ? '__custom' : priceParam}
              onChange={(v) => {
                if (v === '__custom') { setCustom({ min: price.min != null ? String(price.min) : '', max: price.max != null ? String(price.max) : '' }); setCustomOpen(true) }
                else { setCustomOpen(false); update({ gia: v || null }) }
              }}
            >
              <option value="">Mọi khoảng giá</option>
              {PRICE_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              {priceParam && !isPreset && <option value={priceParam}>{priceText(price)}</option>}
              <option value="__custom">Tuỳ chỉnh khoảng giá…</option>
            </Select>
            {customOpen && (
              <form onSubmit={applyCustom} className="absolute left-0 right-0 top-full z-30 mt-2 flex flex-col gap-3 rounded-luna-sm border border-luna-line bg-luna-card p-4 shadow-2xl sm:right-auto sm:w-80">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">Tuỳ biến khoảng giá (VND)</p>
                <div className="flex items-center gap-2">
                  <input inputMode="numeric" aria-label="Giá từ" placeholder="Từ" value={custom.min} onChange={(e) => setCustom((c) => ({ ...c, min: e.target.value }))} className={`${inputCls} luna-num`} />
                  <span className="text-luna-body">–</span>
                  <input inputMode="numeric" aria-label="Giá đến" placeholder="Đến" value={custom.max} onChange={(e) => setCustom((c) => ({ ...c, max: e.target.value }))} className={`${inputCls} luna-num`} />
                </div>
                {customError && <p role="alert" className="text-xs text-luna-danger">{customError}</p>}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => { setCustomOpen(false); setCustomError('') }} className={`${btnGhost} !px-4 !py-2`}>Huỷ</button>
                  <button type="submit" className={`${btnPrimary} !px-4 !py-2`}>Áp dụng</button>
                </div>
              </form>
            )}
          </div>
          <Select label="Tình trạng" value={condition} onChange={(v) => update({ 'tinh-trang': v || null })}>
            <option value="">Mọi tình trạng</option>
            {CONDITIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </div>

        <AuctionKindToggle value={kind} onChange={(k) => update({ loai: k || null })} />

        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div role="tablist" aria-label="Trạng thái phiên" className="flex gap-1 overflow-x-auto rounded-full border border-luna-line bg-luna-surface/70 p-1">
            {TABS.map((t) => {
              const active = t.key === tabDef.key
              const n = counts.data?.[t.count]
              return (
                <button
                  key={t.key}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => update({ 'trang-thai': t.key === TABS[0].key ? null : t.key })}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${active ? 'bg-luna-primary text-luna-on-primary' : 'text-luna-body hover:text-luna-primary'}`}
                >
                  {t.label}
                  {n != null && (
                    <span className={`luna-num rounded-full px-1.5 text-[10px] ${active ? 'bg-luna-surface/20' : t.hot && n > 0 ? 'bg-luna-danger/15 text-luna-danger' : 'bg-luna-elevated'}`}>{n}</span>
                  )}
                </button>
              )
            })}
          </div>
          <div className="flex items-center gap-2">
            <Icon name="sort" className="text-lg text-luna-body" />
            <Select label="Sắp xếp" value={sort} onChange={(v) => update({ 'sap-xep': v === defaultSort ? null : v })} className="w-full sm:w-64">
              {sortOptions.map((s) => <option key={s.value} value={s.value}>Sắp xếp: {s.label}</option>)}
            </Select>
          </div>
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-luna-line/60 pt-3 text-xs">
            <span className="flex items-center gap-1 text-luna-body"><Icon name="filter_alt" className="text-sm" />Đang lọc:</span>
            {chips.map((c) => <Chip key={c.key} onClear={c.clear}>{c.label}</Chip>)}
            <button type="button" onClick={resetAll} className="ml-1 font-semibold text-luna-primary hover:underline">Xoá tất cả</button>
          </div>
        )}
      </section>

      {/* Lưới phiên */}
      <p role="status" className="text-xs text-luna-body">
        {list.loading ? 'Đang tải phiên đấu giá…' : <>Có <span className="luna-num font-semibold text-luna-text">{total}</span> phiên {tabDef.label.toLowerCase()}</>}
      </p>
      {list.loading && !list.data ? (
        <CardSkeletons count={8} grid={grid} />
      ) : list.error ? (
        <EmptyBlock icon="cloud_off" title="Chưa tải được danh sách phiên" text={list.error}>
          <button type="button" onClick={() => setTick((n) => n + 1)} className={btnPrimary}>Thử lại</button>
        </EmptyBlock>
      ) : items.length === 0 ? (
        <EmptyBlock
          icon="manage_search"
          title={chips.length ? 'Không có phiên phù hợp với bộ lọc' : `Chưa có phiên ${tabDef.label.toLowerCase()}`}
          text={chips.length ? 'Hãy bỏ bớt tiêu chí lọc, mở rộng khoảng giá hoặc chọn danh mục khác.' : 'Các phiên mới được lên lịch liên tục. Hãy xem các trạng thái khác.'}
        >
          {chips.length > 0 && <button type="button" onClick={resetAll} className={btnGhost}><Icon name="restart_alt" className="text-base" />Đặt lại tất cả bộ lọc</button>}
        </EmptyBlock>
      ) : (
        <div className={`${grid} transition-opacity ${list.loading ? 'pointer-events-none opacity-50' : ''}`}>
          {items.map((lot) => {
            const watched = watchOverrides[lot.auction_id] ?? lot.is_watchlisted
            return (
              <AuctionCard
                key={lot.auction_id}
                lot={lot}
                now={now}
                href={`/auction/${encodeURIComponent(lot.auction_id)}`}
                watch={{ active: watched, onToggle: () => void toggleWatch(lot.auction_id, watched) }}
              />
            )
          })}
        </div>
      )}

      {total > 0 && !list.error && (
        <Pager page={page} totalPages={totalPages} total={total} shown={items.length} size={PAGE_SIZE} unit="phiên đấu giá" onChange={(p) => { update({ trang: p > 1 ? String(p) : null }, true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
      )}

      {/* Ghi chú quy chế */}
      <section className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-card/70 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-luna-elevated text-luna-primary"><Icon name="verified_user" className="text-xl" /></span>
          <div>
            <h2 className="text-sm font-semibold text-luna-text">Đặt cọc trước khi đặt giá</h2>
            <p className="mt-1 text-sm leading-relaxed text-luna-body">
              Tiền cọc được khoá từ ví khi bạn tham gia phiên và hoàn lại khi bạn không thắng. Phiên được tự gia hạn khi có lượt đặt giá ở những phút cuối.
            </p>
          </div>
        </div>
        <Link to="/huong-dan" className="flex shrink-0 items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">
          Chi tiết quy chế đấu giá <Icon name="arrow_forward" className="text-base" />
        </Link>
      </section>

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-luna-primary/40 bg-luna-card/95 px-5 py-2.5 text-sm text-luna-text shadow-2xl backdrop-blur transition-[opacity,translate] duration-400 ease-[ease] starting:opacity-0 motion-safe:starting:translate-y-full">
          <Icon name="favorite" className="text-base text-luna-danger" />{toast}
        </div>
      )}
    </div>
  )
}
