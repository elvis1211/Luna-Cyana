import { useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { AuctionCard, CardSkeletons } from '../../components/guest/LunaCards'
import { LunaLayout } from '../../components/guest/LunaLayout'
import { TRENDING, sortByDesignOrder } from '../../components/guest/lunaHomeData'
import { EmptyBlock, LunaSection, PageHero, Pager, SectionHeading } from '../../components/guest/LunaUi'
import { useAsync } from '../../components/guest/useAsync'
import { useNow } from '../../hooks/useNow'
import { liveAuctionService } from '../../services/liveAuctionService'
import { formatCount } from '../../utils/format'
import type { AuctionSort, AuctionTab } from '../../types/liveAuction'
import { AuctionKindToggle } from '../../components/guest/AuctionKind'
import { KIND_PARAM } from '../../components/guest/auctionKindData'

const PAGE_SIZE = 9

const TABS: { key: string; tab: AuctionTab; label: string; count: 'live_now' | 'upcoming' | 'ended' }[] = [
  { key: 'dang-dien-ra', tab: 'LIVE_NOW', label: 'Đang diễn ra', count: 'live_now' },
  { key: 'sap-dien-ra', tab: 'UPCOMING', label: 'Sắp diễn ra', count: 'upcoming' },
  { key: 'da-ket-thuc', tab: 'ENDED', label: 'Đã kết thúc', count: 'ended' },
]

const SORTS: { value: AuctionSort; label: string }[] = [
  { value: 'ENDING_SOONEST', label: 'Sắp kết thúc trước' },
  { value: 'PRICE_DESC', label: 'Giá cao nhất' },
  { value: 'MOST_BIDS', label: 'Nhiều lượt đặt giá' },
  { value: 'NEWLY_LISTED', label: 'Mới niêm yết' },
]

const RULES = [
  { icon: 'account_balance_wallet', title: '01. Tiền cọc tham gia',
    body: 'Bằng 10% giá khởi điểm, làm tròn lên bội số 10.000 ₫ (giá khởi điểm tối thiểu 100.000 ₫). Cọc khóa một lần cho cả phiên, phải có trước khi trả giá, bật đấu giá tự động hoặc bấm Mua ngay.' },
  { icon: 'trending_up', title: '02. Bước giá & Đặt giá',
    body: 'Mỗi phiên có một bước giá cố định: 5%, 10%, 15% giá khởi điểm hoặc tùy chỉnh không thấp hơn 5%. Trả giá thủ công hoặc bật đấu giá tự động với mức trần bí mật; hệ thống chỉ trả cao hơn đối thủ đúng một bước.' },
  { icon: 'update', title: '03. Gia hạn chống phút chót',
    body: 'Lượt trả giá hợp lệ trong 10 phút cuối (kể cả do đấu giá tự động) kéo dài phiên thêm 3 phút, không giới hạn số lần.' },
  { icon: 'shopping_cart_checkout', title: '04. Cơ chế Mua ngay (Buy Now)',
    body: 'Phiên có giá Mua ngay (cao hơn giá sàn bảo lưu) thì nút Mua ngay hiện suốt phiên. Bấm Mua ngay là phiên kết thúc tức thì, bạn thắng đúng giá đó và người khác được hoàn cọc.' },
  { icon: 'lock', title: '05. Giá sàn bảo lưu (Reserve)',
    body: 'Mức giá sàn hoàn toàn được giữ bí mật. Khi kết thúc phiên mà giá cao nhất chưa chạm ngưỡng sàn bảo lưu, phiên không khớp lệnh và Luna Cyana hoàn lại 100% tiền cọc cho các bên.' },
  { icon: 'verified', title: '06. Nghĩa vụ sau chiến thắng',
    body: 'Người thắng thanh toán phần còn lại trong 24 giờ. Quá hạn vì lý do cá nhân sẽ mất 100% cọc (70% cho người bán, 30% cho nền tảng) và bị trừ 20 điểm uy tín; lô không chuyển cho người trả giá thứ hai.' },
]

const selectCls =
  'w-full cursor-pointer appearance-none rounded-luna-sm border border-luna-line bg-luna-input py-2.5 pl-4 pr-10 text-sm text-luna-input-ink focus:border-luna-primary focus:outline-none'

export function AuctionsPage() {
  const [params, setParams] = useSearchParams()
  const tabDef = TABS.find((t) => t.key === params.get('trang-thai')) ?? TABS[0]
  const category = params.get('danh-muc') ?? ''
  const keyword = params.get('q') ?? ''
  const sort = (SORTS.find((s) => s.value === params.get('sap-xep'))?.value ?? 'ENDING_SOONEST') as AuctionSort
  const page = Math.max(1, Number(params.get('trang')) || 1)
  const kind = KIND_PARAM[params.get('loai') ?? ''] ? (params.get('loai') as string) : ''
  const [draft, setDraft] = useState(keyword)
  const now = useNow(1000)

  /** Đổi một tham số trên URL; mọi thay đổi bộ lọc đưa về trang 1 */
  const update = (patch: Record<string, string | null>, keepPage = false) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!keepPage) next.delete('trang')
    setParams(next, { replace: true })
  }

  const filters = { keyword: keyword || undefined, category_id: category || undefined, service_type: kind ? KIND_PARAM[kind] : undefined }
  const listKey = JSON.stringify({ t: tabDef.tab, ...filters, sort, page })
  const list = useAsync(
    () => liveAuctionService.list({ tab: tabDef.tab, ...filters, sort, page, page_size: PAGE_SIZE }),
    listKey,
  )
  const tabs = useAsync(() => liveAuctionService.tabCounts(filters), JSON.stringify(filters))
  const categories = useAsync(() => liveAuctionService.categories().then((r) => sortByDesignOrder(r.items)), 'cats')

  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0
  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grid = 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3'

  function onSearch(e: FormEvent) {
    e.preventDefault()
    update({ q: draft.trim() || null })
  }

  return (
    <LunaLayout title="Đấu giá">
      <PageHero
        eyebrow="Đấu giá theo thời gian"
        title="ĐẤU GIÁ"
        desc="Mỗi phiên là một sản phẩm, do đội ngũ Luna Cyana định giá và lên lịch. Đặt cọc một lần, trả giá thủ công hoặc bật Auto-bid."
      >
        <ul className="mt-1 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-luna-body">
          {[['verified_user', 'Thẩm định độc bản'], ['lock_clock', 'Cọc 10%, hoàn 100% khi thua'], ['gavel', 'Gia hạn tự động chống bắn tỉa']].map(([i, t]) => (
            <li key={t} className="flex items-center gap-1.5"><Icon name={i} className="text-base text-luna-primary" />{t}</li>
          ))}
        </ul>
      </PageHero>

      {/* Thanh lọc */}
      <section aria-label="Bộ lọc phiên đấu giá" className="sticky top-20 z-30 w-full border-y border-luna-line/60 bg-luna-surface/90 px-6 py-4 backdrop-blur-md lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col gap-3">
          <AuctionKindToggle value={kind} onChange={(k) => update({ loai: k || null })} />
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div role="tablist" aria-label="Trạng thái phiên" className="flex gap-1 overflow-x-auto rounded-full border border-luna-line bg-luna-card p-1">
              {TABS.map((t) => {
                const active = t.key === tabDef.key
                const count = tabs.data?.[t.count]
                return (
                  <button
                    key={t.key}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => update({ 'trang-thai': t.key === TABS[0].key ? null : t.key })}
                    className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${active ? 'bg-luna-primary text-luna-on-primary' : 'text-luna-body hover:text-luna-primary'}`}
                  >
                    {t.label}{count != null && <span className="luna-num"> ({formatCount(count)})</span>}
                  </button>
                )
              })}
            </div>
            <form role="search" onSubmit={onSearch} className="relative w-full md:max-w-xs">
              <label htmlFor="auction-search" className="sr-only">Tìm phiên đấu giá</label>
              <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
              <input
                id="auction-search"
                type="search"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  if (!e.target.value && keyword) update({ q: null })
                }}
                placeholder="Tên, thương hiệu hoặc mã lot…"
                className="w-full rounded-luna-sm border border-luna-line bg-luna-input py-2.5 pl-10 pr-4 text-sm text-luna-input-ink placeholder:text-luna-input-ink/50 focus:border-luna-primary focus:outline-none"
              />
            </form>
          </div>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <label htmlFor="auction-category" className="sr-only">Danh mục</label>
                <select id="auction-category" value={category} onChange={(e) => update({ 'danh-muc': e.target.value || null })} className={selectCls}>
                  <option value="">Tất cả danh mục{categories.data ? ` (${categories.data.length} danh mục)` : ''}</option>
                  {(categories.data ?? []).map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
                </select>
                <Icon name="expand_more" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
              </div>
              {TRENDING.slice(0, 3).map((t) => (
                <button key={t} type="button" onClick={() => { setDraft(t); update({ q: t }) }}
                  className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${keyword === t ? 'border-luna-primary text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-primary'}`}>
                  #{t.replace(/\s+/g, '')}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="auction-sort" className="whitespace-nowrap text-xs text-luna-body">Sắp xếp:</label>
              <div className="relative w-full sm:w-56">
                <select id="auction-sort" value={sort} onChange={(e) => update({ 'sap-xep': e.target.value === 'ENDING_SOONEST' ? null : e.target.value })} className={selectCls}>
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <Icon name="sort" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Lưới phiên */}
      <LunaSection className="pt-10!">
        <p className="text-xs text-luna-body" role="status">
          {list.loading ? 'Đang tải phiên đấu giá…' : `Hiển thị ${items.length} / ${formatCount(total)} phiên ${tabDef.label.toLowerCase()}`}
          {keyword && <> cho “<span className="text-luna-primary">{keyword}</span>”</>}
        </p>
        {list.loading ? (
          <CardSkeletons count={6} grid={grid} />
        ) : list.error ? (
          <EmptyBlock icon="cloud_off" title="Chưa tải được danh sách phiên" text="Hệ thống đang bận hoặc mất kết nối. Vui lòng thử lại sau ít phút." />
        ) : items.length === 0 ? (
          <EmptyBlock
            icon="gavel"
            title={keyword || category ? 'Không có phiên phù hợp bộ lọc' : `Chưa có phiên ${tabDef.label.toLowerCase()}`}
            text="Các phiên mới được Hội đồng Thẩm định lên lịch liên tục. Hãy xem các trạng thái khác hoặc khám phá sản phẩm Mua ngay."
          >
            {(keyword || category) && (
              <button type="button" onClick={() => { setDraft(''); update({ q: null, 'danh-muc': null }) }}
                className="rounded-full border border-luna-primary/40 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-luna-primary hover:bg-luna-elevated">
                Xoá bộ lọc
              </button>
            )}
          </EmptyBlock>
        ) : (
          <div className={grid}>
            {items.map((lot) => <AuctionCard key={lot.auction_id} lot={lot} now={now} />)}
          </div>
        )}
        <Pager page={page} totalPages={totalPages} onChange={(p) => { update({ trang: p > 1 ? String(p) : null }, true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
      </LunaSection>

      {/* Quy định */}
      <LunaSection id="quy-dinh" tone="abyss">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <SectionHeading eyebrow="Minh bạch & chuẩn mực" title="QUY ĐỊNH ĐẤU GIÁ" />
          <p className="max-w-md text-sm text-luna-body">
            Các quy tắc được hệ thống áp dụng tự động cho mọi phiên, bảo đảm sân chơi công bằng cho toàn thể thành viên.
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {RULES.map((r) => (
            <li key={r.title} className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-card p-6 transition-colors hover:border-luna-primary/50">
              <span className="flex size-11 items-center justify-center rounded-luna-sm border border-luna-primary/40 bg-luna-primary/10 text-luna-primary">
                <Icon name={r.icon} className="text-2xl" />
              </span>
              <h3 className="text-lg font-bold text-luna-text">{r.title}</h3>
              <p className="text-sm leading-relaxed text-luna-body">{r.body}</p>
            </li>
          ))}
        </ul>
      </LunaSection>

      {/* Online vs Premium */}
      <LunaSection>
        <SectionHeading center eyebrow="Phân định phân hạng phiên" title="ONLINE vs PREMIUM VAULT" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {[
            { title: 'Phiên Đấu Giá Online', icon: 'local_shipping', intro: 'Mô hình linh hoạt dành cho các tác phẩm độc lập hoặc nhà sưu tập cá nhân uy tín:',
              points: ['Người bán tự lưu giữ hiện vật trong suốt thời gian diễn ra phiên đấu giá.', 'Gửi bưu tá GHN Express có bảo hiểm sau khi người thắng thanh toán đủ 100%.', 'Luna Cyana giữ tiền 7 ngày trước khi giải ngân và hỗ trợ xử lý trả hàng.'],
              pointIcon: 'check', foot: 'Phí ký gửi 99k / 199k / 299k theo giá trị thị trường • Hoa hồng 6% khi bán được' },
            { title: 'Phiên Đấu Giá Premium Vault', icon: 'shield', intro: 'Chuẩn mực tối thượng của viện di sản và các báu vật giá trị cao:',
              points: ['Người bán gửi hàng về kho Luna Cyana sau khi trả phí ký gửi.', 'Kho nhận hàng, chụp ảnh xác nhận và kiểm tra theo checklist; bộ phận đấu giá đối chiếu trong 1 ngày làm việc.', 'Kho đóng gói và giao GHN cho người thắng sau khi thanh toán đủ.'],
              pointIcon: 'verified', foot: 'Phí ký gửi 299k / 499k / 999k theo giá trị thị trường • Hoa hồng 6% khi bán được', premium: true },
          ].map((c) => (
            <article key={c.title} className={`flex flex-col gap-4 rounded-luna border p-6 shadow-xl ${c.premium ? 'border-luna-primary/40 bg-luna-elevated/70' : 'border-luna-line bg-luna-card'}`}>
              <div className="flex items-center justify-between">
                <h3 className={`rounded-luna-sm px-3 py-1 font-sans text-sm font-bold ${c.premium ? 'bg-luna-primary text-luna-on-primary' : 'bg-luna-elevated text-luna-primary'}`}>{c.title}</h3>
                <Icon name={c.icon} className="text-2xl text-luna-primary" />
              </div>
              <p className="text-sm text-luna-body">{c.intro}</p>
              <ul className="flex flex-col gap-2 text-sm text-luna-text">
                {c.points.map((p) => <li key={p} className="flex items-start gap-2"><Icon name={c.pointIcon} className="mt-0.5 text-base text-luna-primary" />{p}</li>)}
              </ul>
              <p className="mt-auto border-t border-luna-line/60 pt-3 text-xs text-luna-body">{c.foot}</p>
            </article>
          ))}
        </div>
      </LunaSection>
    </LunaLayout>
  )
}
