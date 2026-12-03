import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { Banner, PageHeader, Pager, Select } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary, inputCls, relativeDay } from '../../components/buyer/buyerStyles'
import { FallbackImg } from '../../components/guest/LunaCards'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { Icon } from '../../components/common/Icon'
import { ProductStatusChips } from '../../components/seller-product/ProductStatusChips'
import { getErrorMessage } from '../../services/apiError'
import { sellerProductService } from '../../services/sellerProductService'
import type { InventoryType } from '../../types/reviewTask'
import type { SellerProductStatus, SellerProductSummary } from '../../types/sellerProduct'

const PAGE_SIZE = 10

const STATUS_OPTIONS: { value: SellerProductStatus | ''; label: string }[] = [
  { value: '', label: 'Mọi trạng thái' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { value: 'REJECTED', label: 'Không đạt' },
]

const SORTS = {
  moi: { label: 'Mới cập nhật nhất', cmp: (a: SellerProductSummary, b: SellerProductSummary) => Date.parse(b.updated_at) - Date.parse(a.updated_at) },
  'gia-cao': { label: 'Giá: cao đến thấp', cmp: (a: SellerProductSummary, b: SellerProductSummary) => (b.price ?? 0) - (a.price ?? 0) },
  'gia-thap': { label: 'Giá: thấp đến cao', cmp: (a: SellerProductSummary, b: SellerProductSummary) => (a.price ?? 0) - (b.price ?? 0) },
  'ton-kho': { label: 'Tồn kho nhiều nhất', cmp: (a: SellerProductSummary, b: SellerProductSummary) => b.quantity - a.quantity },
} as const
type SortKey = keyof typeof SORTS

const TABS: { key: InventoryType; icon: string; title: string; text: string }[] = [
  { key: 'DIRECT_SALE', icon: 'storefront', title: 'Bán trực tiếp', text: 'Giá cố định do bạn đặt, người mua thanh toán qua ví hoặc VNPAY.' },
  { key: 'CONSIGNMENT', icon: 'gavel', title: 'Ký gửi đấu giá', text: 'Bộ phận đấu giá thẩm định, định giá và xếp vào phiên Online hoặc Premium.' },
]

/** Kho của người bán (Kho_seller.html): hai kho độc lập (BR-INV-01), mỗi sản phẩm phải qua thẩm định (BR-MOD-01). */
export function SellerInventoryPage() {
  return (
    <SellerLayout title="Kho của tôi">
      <Inventory />
    </SellerLayout>
  )
}

function Inventory() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const inventory: InventoryType = params.get('kho') === 'CONSIGNMENT' ? 'CONSIGNMENT' : 'DIRECT_SALE'
  const rawStatus = params.get('trang-thai') ?? params.get('status')
  const status = STATUS_OPTIONS.some((o) => o.value && o.value === rawStatus) ? (rawStatus as SellerProductStatus) : ''
  const keyword = params.get('q') ?? ''
  const category = params.get('dm') ?? ''
  const sort: SortKey = (params.get('sx') as SortKey) in SORTS ? (params.get('sx') as SortKey) : 'moi'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [draft, setDraft] = useState(keyword)
  const [all, setAll] = useState<SellerProductSummary[] | null>(null)
  const [counts, setCounts] = useState<Record<InventoryType, number | null>>({ DIRECT_SALE: null, CONSIGNMENT: null })
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)
  const [loadedKey, setLoadedKey] = useState('')
  const queryKey = `${inventory}|${keyword}|${reloadKey}`
  const loading = loadedKey !== queryKey

  // Xoá thông báo khỏi history để tải lại trang không hiện lại
  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate])

  // Backend chưa lọc theo kho / trạng thái / danh mục: tải tối đa 100 sản phẩm theo từ khoá rồi lọc, sắp xếp, phân trang tại đây
  useEffect(() => {
    let alive = true
    Promise.all([
      sellerProductService.listMyProducts({ inventory_type: inventory, keyword: keyword || undefined, page: 1, size: 100 }),
      sellerProductService.listMyProducts({ inventory_type: 'DIRECT_SALE', size: 1 }),
      sellerProductService.listMyProducts({ inventory_type: 'CONSIGNMENT', size: 1 }),
    ])
      .then(([list, direct, consign]) => {
        if (!alive) return
        setAll(list.data)
        setCounts({ DIRECT_SALE: direct.pagination.total_items, CONSIGNMENT: consign.pagination.total_items })
        setError('')
      })
      .catch((e) => alive && setError(getErrorMessage(e)))
      .finally(() => alive && setLoadedKey(queryKey))
    return () => { alive = false }
  }, [inventory, keyword, queryKey])

  const categories = useMemo(() => [...new Set((all ?? []).map((r) => r.category_name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi')), [all])
  const filtered = useMemo(
    // Sản phẩm đã duyệt có bản sửa chờ duyệt / không đạt được lọc theo trạng thái của bản sửa
    () => (all ?? []).filter((r) => (!status || (r.revision_status ?? r.status) === status) && (!category || r.category_name === category)).sort(SORTS[sort].cmp),
    [all, status, category, sort],
  )
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const filtering = !!(status || category || keyword)

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    next.delete('status')
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setParams(next)
  }
  const reset = () => { setDraft(''); setParams(inventory === 'CONSIGNMENT' ? { kho: 'CONSIGNMENT' } : {}) }
  const submitSearch = (e: FormEvent) => { e.preventDefault(); update({ q: draft.trim() || undefined }) }
  const direct = inventory === 'DIRECT_SALE'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        trail={['Kênh người bán', 'Kho']}
        title="Kho của tôi"
        text="Quản lý sản phẩm bán trực tiếp và hồ sơ ký gửi đấu giá. Mỗi sản phẩm phải được bộ phận thẩm định duyệt trước khi lên sàn."
        aside={<Link to={`/seller/inventory/new${direct ? '' : '?kho=CONSIGNMENT'}`} className={btnPrimary}><Icon name="add" className="text-base" />Thêm sản phẩm</Link>}
      />

      {notice && <Banner tone="ok" icon="check_circle" action={<button type="button" onClick={() => setNotice(null)} className={btnGhost}>Đóng</button>}>{notice}</Banner>}

      <div role="tablist" aria-label="Loại kho" className="grid gap-3 sm:grid-cols-2">
        {TABS.map((t) => {
          const on = inventory === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => { setDraft(''); setParams(t.key === 'CONSIGNMENT' ? { kho: 'CONSIGNMENT' } : {}) }}
              className={`flex items-start gap-4 rounded-luna border p-5 text-left transition-colors ${on ? 'border-luna-primary/60 bg-luna-primary/5 shadow-[0_0_24px_rgb(116_220_229/0.08)]' : 'border-luna-line bg-luna-elevated/40 hover:border-luna-primary/30'}`}
            >
              <span className={`grid size-11 shrink-0 place-items-center rounded-full ${on ? 'bg-luna-primary/15 text-luna-primary' : 'bg-luna-elevated text-luna-body'}`}><Icon name={t.icon} className="text-2xl" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={`text-base font-semibold uppercase tracking-wider ${on ? 'text-luna-primary' : 'text-luna-text'}`}>{t.title}</span>
                  <span className="text-xs text-luna-body"><span className="luna-num text-xl font-bold text-luna-text">{counts[t.key] ?? '–'}</span> sản phẩm</span>
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-luna-body">{t.text}</span>
              </span>
            </button>
          )
        })}
      </div>

      <p className="flex items-start gap-2 rounded-luna-sm border border-luna-line bg-luna-card/70 px-4 py-3 text-xs leading-relaxed text-luna-body">
        <Icon name="info" className="shrink-0 text-base text-luna-primary" />
        Hai kho vận hành độc lập. Muốn đổi hình thức bán, hãy tạo hồ sơ sản phẩm mới ở kho tương ứng.
        {!direct && ' Sản phẩm đã duyệt trong kho ký gửi chưa lên đấu giá cho tới khi bạn đăng ký dịch vụ ký gửi Online hoặc Premium.'}
      </p>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <form role="search" onSubmit={submitSearch} className="relative min-w-0 flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-luna-input-ink/60" />
          <input type="search" value={draft} maxLength={100} onChange={(e) => setDraft(e.target.value)} aria-label="Tìm sản phẩm" placeholder="Tìm theo tên sản phẩm, thương hiệu, danh mục…" className={`${inputCls} !pl-10`} />
        </form>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Select label="Danh mục" value={category} onChange={(v) => update({ dm: v || undefined })}>
            <option value="">Tất cả danh mục</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select label="Trạng thái duyệt" value={status} onChange={(v) => update({ 'trang-thai': v || undefined })}>
            {STATUS_OPTIONS.map((o) => <option key={o.label} value={o.value}>{o.label}</option>)}
          </Select>
          <Select label="Sắp xếp" value={sort} onChange={(v) => update({ sx: v === 'moi' ? undefined : v })}>
            {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
          </Select>
          <button type="button" onClick={reset} disabled={!filtering && sort === 'moi'} title="Đặt lại bộ lọc" aria-label="Đặt lại bộ lọc" className={`${btnGhost} justify-center`}><Icon name="restart_alt" className="text-lg" /></button>
        </div>
      </div>

      {error ? (
        <EmptyBlock icon="cloud_off" title="Không tải được kho" text={error}>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className={btnPrimary}>Thử lại</button>
        </EmptyBlock>
      ) : loading && !all ? (
        <div className="flex flex-col gap-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" />)}</div>
      ) : rows.length === 0 ? (
        filtering ? (
          <EmptyBlock icon="filter_alt_off" title="Không có sản phẩm nào khớp bộ lọc" text="Thử đổi từ khoá, mở rộng danh mục hoặc đặt lại bộ lọc.">
            <button type="button" onClick={reset} className={btnPrimary}>Đặt lại bộ lọc</button>
          </EmptyBlock>
        ) : (
          <EmptyBlock icon="inventory_2" title={direct ? 'Kho bán trực tiếp chưa có sản phẩm' : 'Kho ký gửi chưa có sản phẩm'} text={direct ? 'Đăng sản phẩm đầu tiên để tiếp cận người mua trên Luna Cyana.' : 'Tạo hồ sơ sản phẩm ký gửi để bộ phận đấu giá thẩm định và xếp phiên.'}>
            <Link to={`/seller/inventory/new${direct ? '' : '?kho=CONSIGNMENT'}`} className={btnPrimary}><Icon name="add" className="text-base" />Tạo sản phẩm đầu tiên</Link>
          </EmptyBlock>
        )
      ) : (
        <>
          <div className={`overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/40 transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <div className="hidden grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)_80px_200px] gap-4 border-b border-luna-line px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-luna-body lg:grid">
              <span>Sản phẩm</span><span>Danh mục</span><span>Trạng thái duyệt</span><span className="text-right">{direct ? 'Giá bán' : 'Giá'}</span><span className="text-right">Số lượng</span><span className="text-right">Thao tác</span>
            </div>
            <ul className="divide-y divide-luna-line/60">
              {rows.map((r) => <Row key={r.product_id} r={r} direct={direct} />)}
            </ul>
          </div>
          <Pager page={current} totalPages={totalPages} total={filtered.length} shown={rows.length} size={PAGE_SIZE} unit="sản phẩm" onChange={(p) => update({ page: String(p) })} />
        </>
      )}
    </div>
  )
}

/** direct = Kho Mua ngay; Kho Ký Gửi không có giá bán, giá do phiên đấu giá quyết định */
function Row({ r, direct }: { r: SellerProductSummary; direct: boolean }) {
  const href = `/seller/inventory/${encodeURIComponent(r.product_id)}`
  const editable = r.status !== 'PENDING_REVIEW' && r.revision_status !== 'PENDING_REVIEW' && !r.locked_reason
  return (
    <li className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-4 gap-y-3 px-4 py-4 transition-colors hover:bg-luna-elevated/30 sm:px-5 lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)_80px_200px] lg:items-center">
      <div className="row-span-2 lg:row-span-1 lg:flex lg:min-w-0 lg:items-center lg:gap-4">
        <div className="size-16 shrink-0 overflow-hidden rounded-luna-sm bg-luna-elevated lg:size-14"><FallbackImg src={r.cover_url} categoryName={r.category_name} alt="" /></div>
        <div className="hidden min-w-0 lg:block">
          <Link to={href} className="line-clamp-2 font-semibold text-luna-text hover:text-luna-primary">{r.name}</Link>
          <p className="luna-num mt-0.5 text-xs text-luna-body">Mã: {r.product_id} · {relativeDay(r.updated_at)}</p>
        </div>
      </div>
      <div className="min-w-0 lg:hidden">
        <Link to={href} className="line-clamp-2 font-semibold text-luna-text hover:text-luna-primary">{r.name}</Link>
        <p className="mt-0.5 text-xs text-luna-body">{r.category_name} · <span className="luna-num">{r.product_id}</span></p>
      </div>
      <p className="hidden text-sm text-luna-body lg:block">{r.category_name}</p>
      <div className="col-start-2 min-w-0 lg:col-start-auto">
        <ProductStatusChips status={r.status} submissionNo={r.submission_no} revisionStatus={r.revision_status} locked={r.locked_reason != null} />
        {r.status === 'REJECTED' && r.reject_reason && <p className="mt-1.5 line-clamp-2 text-xs text-luna-danger/90">{r.reject_reason}</p>}
      </div>
      <div className="col-span-2 flex items-center justify-between gap-3 border-t border-luna-line/60 pt-3 lg:contents">
        {direct
          ? <p className="luna-num text-sm font-semibold text-luna-text lg:text-right">{r.price != null ? money(r.price) : '—'}</p>
          : <p className="text-sm text-luna-muted lg:text-right">Theo phiên đấu giá</p>}
        <p className="luna-num text-sm text-luna-body lg:text-right"><span className="lg:hidden">SL </span>{String(r.quantity).padStart(2, '0')}</p>
        <div className="flex justify-end gap-2">
          <Link to={href} className="whitespace-nowrap rounded-luna-sm px-3 py-1.5 text-xs font-semibold text-luna-body hover:bg-luna-elevated hover:text-luna-text">Xem</Link>
          {editable && (
            <Link to={`${href}/edit`} className={`whitespace-nowrap rounded-luna-sm px-3 py-1.5 text-xs font-semibold ${r.status === 'REJECTED' ? 'bg-luna-primary text-luna-on-primary hover:brightness-110' : 'border border-luna-line text-luna-primary hover:border-luna-primary/50'}`}>
              {r.status === 'REJECTED' ? 'Sửa & gửi lại' : 'Chỉnh sửa'}
            </Link>
          )}
        </div>
      </div>
    </li>
  )
}
