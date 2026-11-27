import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { PageHeader, Pager, Pill, Select } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { hmsLeft, money, startText } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { AUCTION_STATUS, auctionOutcome } from '../../components/seller/auction/auctionLabels'
import { sellerAuctionHref } from '../../components/seller/dashboard/dashboardData'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { sellerAuctionService } from '../../services/sellerAuctionService'
import { pad2 } from '../../utils/format'
import { PremiumBadge } from '../../components/guest/AuctionKind'
import type { SellerAuction, SellerAuctionListResponse, SellerAuctionSort, SellerAuctionSummary, SellerAuctionTab } from '../../types/sellerAuction'

const PAGE_SIZE = 10

/** Tab luôn hiện; các tab còn lại chỉ hiện khi có phiên (người bán không tự tạo phiên nữa) */
const TABS: { key: SellerAuctionTab; label: string; count: (s: SellerAuctionSummary) => number; always?: boolean }[] = [
  { key: 'ALL', label: 'Tất cả', count: (s) => s.total, always: true },
  { key: 'LIVE', label: 'Đang diễn ra', count: (s) => s.live, always: true },
  { key: 'UPCOMING', label: 'Sắp mở', count: (s) => s.upcoming, always: true },
  { key: 'ENDED', label: 'Đã kết thúc', count: (s) => s.ended, always: true },
  { key: 'CANCELLED', label: 'Đã huỷ', count: (s) => s.cancelled ?? 0 },
  { key: 'PENDING_REVIEW', label: 'Chờ duyệt', count: (s) => s.pending_review ?? 0 },
  { key: 'REJECTED', label: 'Bị từ chối', count: (s) => s.rejected ?? 0 },
  { key: 'DRAFT', label: 'Bản nháp', count: (s) => s.draft },
]
const TAB_KEYS = TABS.map((t) => t.key)

/** Phiên đấu giá của người bán: các phiên bộ phận đấu giá lập từ hồ sơ ký gửi */
export function SellerAuctionsPage() {
  return (
    <SellerLayout title="Phiên đấu giá của tôi">
      <Auctions />
    </SellerLayout>
  )
}

function Auctions() {
  const [params, setParams] = useSearchParams()
  const tab: SellerAuctionTab = TAB_KEYS.includes(params.get('tab') as SellerAuctionTab) ? (params.get('tab') as SellerAuctionTab) : 'ALL'
  const sort: SellerAuctionSort = params.get('sx') === 'ADDED_TIME' ? 'ADDED_TIME' : 'UPCOMING_TIME'
  const search = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [draft, setDraft] = useState(search)
  const [summary, setSummary] = useState<SellerAuctionSummary | null>(null)
  const [result, setResult] = useState<{ key: string; data?: SellerAuctionListResponse; error?: string } | null>(null)
  const [reload, setReload] = useState(0)
  const now = useNow(1000)

  useEffect(() => {
    let alive = true
    sellerAuctionService.mySummary().then((s) => alive && setSummary(s), () => {})
    return () => { alive = false }
  }, [])

  const key = `${tab}|${sort}|${page}|${search}|${reload}`
  useEffect(() => {
    let alive = true
    sellerAuctionService
      .myAuctions({ tab, sort, page, size: PAGE_SIZE, search: search || undefined })
      .then((data) => alive && setResult({ key, data }), (e) => alive && setResult({ key, error: getErrorMessage(e) }))
    return () => { alive = false }
  }, [key, tab, sort, page, search])

  const loading = !result || result.key !== key
  const rows = result?.data?.data ?? []
  const pg = result?.data?.pagination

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
        trail={['Kênh người bán', 'Phiên đấu giá']}
        title="Phiên đấu giá của tôi"
        text="Các phiên do bộ phận đấu giá Luna Cyana lập từ hồ sơ ký gửi của bạn. Theo dõi giá, lượt đặt và kết quả gõ búa."
        aside={<Link to="/seller/consignments" className={btnGhost}><Icon name="move_to_inbox" className="text-base" />Hồ sơ ký gửi</Link>}
      />


      <div className="flex flex-col gap-3">
        {/* Trạng thái: thanh tab gạch chân, cuộn ngang thay vì xuống dòng */}
        <div role="tablist" aria-label="Lọc theo trạng thái" className="flex gap-1 overflow-x-auto [scrollbar-width:none] shadow-[inset_0_-1px_0_var(--color-luna-line)]">
          {TABS.filter((t) => t.always || (summary && t.count(summary) > 0) || tab === t.key).map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => update({ tab: t.key === 'ALL' ? undefined : t.key })}
              className={`inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors ${
                tab === t.key ? 'border-luna-primary text-luna-text' : 'border-transparent text-luna-body hover:text-luna-text'
              }`}
            >
              {t.label}
              {summary && <span className={`luna-num text-xs ${tab === t.key ? 'text-luna-primary' : 'text-luna-muted'}`}>{t.count(summary)}</span>}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <form role="search" onSubmit={submit} className="relative min-w-0 flex-1 sm:max-w-md">
            <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
            <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Tìm phiên" placeholder="Tìm theo tên phiên, mã phiên…" className={`${inputCls} h-10 !py-0 !pl-10`} />
          </form>
          <div className="flex items-center gap-3 sm:ml-auto">
            {pg && (
              <p className="text-sm text-luna-body">
                <span className="luna-num font-semibold text-luna-text">{pg.total_items}</span> phiên
              </p>
            )}
            <Select label="Sắp xếp" value={sort} onChange={(v) => update({ sx: v === 'ADDED_TIME' ? v : undefined })} className="ml-auto w-48 sm:ml-0 [&_select]:h-10 [&_select]:!py-0">
              <option value="UPCOMING_TIME">Theo giờ mở phiên</option>
              <option value="ADDED_TIME">Mới tạo nhất</option>
            </Select>
          </div>
        </div>
        {search && (
          <p className="text-sm text-luna-body">
            Kết quả cho “<span className="text-luna-text">{search}</span>” ·{' '}
            <button type="button" onClick={() => { setDraft(''); update({ q: undefined }) }} className="text-luna-primary hover:underline">
              Xoá tìm kiếm
            </button>
          </p>
        )}
      </div>

      {result?.error && result.key === key ? (
        <EmptyBlock icon="cloud_off" title="Không tải được danh sách phiên" text={result.error}>
          <button type="button" onClick={() => setReload((k) => k + 1)} className={btnPrimary}>Thử lại</button>
        </EmptyBlock>
      ) : loading && !result?.data ? (
        <div className="flex flex-col gap-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-24 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyBlock icon="gavel" title={search ? 'Không có phiên nào khớp từ khoá' : 'Chưa có phiên nào trong mục này'} text={search ? 'Thử từ khoá khác hoặc xoá tìm kiếm.' : 'Phiên đấu giá được lập khi hồ sơ ký gửi của bạn được bộ phận đấu giá xếp lịch.'}>
          {search ? <button type="button" onClick={() => { setDraft(''); update({ q: undefined }) }} className={btnPrimary}>Xoá tìm kiếm</button> : <Link to="/seller/consignments" className={btnPrimary}>Xem hồ sơ ký gửi</Link>}
        </EmptyBlock>
      ) : (
        <>
          <ul className={`flex flex-col gap-3 transition-opacity ${loading ? 'opacity-60' : ''}`}>
            {rows.map((a) => <AuctionRow key={a.auction_id} a={a} now={now} />)}
          </ul>
          {pg && <Pager page={pg.page} totalPages={pg.total_pages} total={pg.total_items} shown={rows.length} size={PAGE_SIZE} unit="phiên" onChange={(p) => update({ page: String(p) })} />}
        </>
      )}
    </div>
  )
}

function AuctionRow({ a, now }: { a: SellerAuction; now: number }) {
  const st = AUCTION_STATUS[a.status]
  const live = a.status === 'ACTIVE'
  const left = live ? hmsLeft(a.end_time, now) : null
  const outcome = auctionOutcome(a)
  const price = live ? a.current_bid ?? a.starting_price ?? null : a.status === 'ENDED' ? a.hammer_price : a.starting_price ?? null
  const priceLabel = live ? 'Giá hiện tại' : a.status === 'ENDED' ? 'Giá gõ búa' : 'Giá khởi điểm'
  const premium = a.service_type === 'PREMIUM'
  return (
    <li>
      <Link to={sellerAuctionHref(a.auction_id)} className={`grid grid-cols-[80px_minmax(0,1fr)] gap-4 rounded-luna border p-4 transition-colors hover:border-luna-primary/40 md:grid-cols-[96px_minmax(0,1fr)_200px_170px] md:items-center ${live ? 'border-luna-danger/30 bg-luna-elevated/60' : premium ? 'border-luna-warning/40 bg-luna-elevated/50' : 'border-luna-line bg-luna-elevated/40'}`}>
        <div className="relative size-20 overflow-hidden rounded-luna-sm bg-luna-elevated md:size-24">
          <FallbackImg src={a.image_url} categoryName={a.category} alt="" />
          {live && <span className="absolute left-1 top-1 flex items-center gap-1 rounded-full bg-luna-danger px-1.5 py-0.5 text-[9px] font-bold text-luna-on-primary"><span className="size-1.5 rounded-full bg-luna-surface motion-safe:animate-pulse" />LIVE</span>}
        </div>
        <div className="min-w-0">
          <p className="luna-num text-xs text-luna-body">#{a.auction_id} · {a.category}</p>
          <h3 className="mt-0.5 line-clamp-2 font-semibold text-luna-text">{a.product_name}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {premium ? <PremiumBadge /> : <Pill tone="mute" icon="storefront">Online · Bạn tự giữ hàng</Pill>}
            <Pill tone={st.tone} icon={st.icon}>{st.label}</Pill>
            {outcome && <Pill tone={outcome.tone}>{outcome.label}</Pill>}
          </div>
        </div>
        <div className="col-span-2 flex items-end justify-between gap-3 border-t border-luna-line/60 pt-3 md:col-span-1 md:block md:border-0 md:pt-0">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-luna-body">{priceLabel}</p>
            <p className={`luna-num text-lg font-bold ${live ? 'text-luna-primary' : 'text-luna-text'}`}>{price != null ? money(price) : '—'}</p>
          </div>
          <p className="text-xs text-luna-body md:mt-1"><span className="luna-num text-luna-text">{a.bid_count}</span> lượt · <span className="luna-num text-luna-text">{a.bidder_count}</span> người</p>
        </div>
        <div className="col-span-2 flex items-center justify-between gap-3 md:col-span-1 md:flex-col md:items-end">
          <p className="text-xs text-luna-body">
            {live && left ? <span className={`luna-num flex items-center gap-1 font-semibold ${left.h === 0 && left.m < 10 ? 'text-luna-danger' : 'text-luna-primary-soft'}`}><Icon name="timer" className="text-sm" />Còn {pad2(left.h)}:{pad2(left.m)}:{pad2(left.s)}</span>
              : a.status === 'SCHEDULED' ? <>Mở {startText(a.start_time)}</>
              : a.status === 'ENDED' || a.status === 'CANCELLED' ? <>Kết thúc {startText(a.end_time)}</>
              : <>Tạo {startText(a.created_at)}</>}
          </p>
          <span className="flex items-center gap-1 text-sm font-semibold text-luna-primary">{live ? 'Theo dõi' : 'Chi tiết'}<Icon name="chevron_right" className="text-lg" /></span>
        </div>
      </Link>
    </li>
  )
}
