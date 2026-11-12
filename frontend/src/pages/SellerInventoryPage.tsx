import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Eyebrow } from '../components/common/Eyebrow'
import { Icon } from '../components/common/Icon'
import { Pagination } from '../components/common/Pagination'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { ProductStatusChips } from '../components/seller-product/ProductStatusChips'
import { Photo } from '../components/staff/ReviewGallery'
import { reviewCard } from '../components/staff/reviewStyles'
import { getErrorMessage } from '../services/apiError'
import { sellerProductService } from '../services/sellerProductService'
import type { InventoryType } from '../types/reviewTask'
import type { SellerProductStatus, SellerProductSummary } from '../types/sellerProduct'
import { formatCount, formatDong, formatViDateTime } from '../utils/format'
import { INVENTORY_LABEL } from '../utils/reviewCriteria'

const PAGE_SIZE = 10
const selectCls =
  'h-10 rounded-lg border border-white/5 bg-[#061b2a] px-3 text-xs text-stone-100 focus:border-amber-300/60 focus:outline-none [color-scheme:dark]'

const STATUS_OPTIONS: { value: SellerProductStatus | ''; label: string }[] = [
  { value: '', label: 'Mọi trạng thái' },
  { value: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Không đạt' },
]

/** Kho của Seller: hai kho độc lập (BR-INV-01), mỗi sản phẩm phải qua REVIEW (BR-MOD-01). */
export function SellerInventoryPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const inventory: InventoryType = params.get('kho') === 'CONSIGNMENT' ? 'CONSIGNMENT' : 'DIRECT_SALE'
  const statusParam = params.get('status')
  const status = STATUS_OPTIONS.some((o) => o.value && o.value === statusParam) ? (statusParam as SellerProductStatus) : undefined
  const keyword = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [draft, setDraft] = useState(keyword)
  const [rows, setRows] = useState<SellerProductSummary[]>([])
  const [totalPages, setTotalPages] = useState(1)
  const [counts, setCounts] = useState<Record<InventoryType, number | null>>({ DIRECT_SALE: null, CONSIGNMENT: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [notice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null)

  useEffect(() => {
    if ((location.state as { notice?: string } | null)?.notice) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate])

  useEffect(() => {
    let active = true
    Promise.all([
      sellerProductService.listMyProducts({ inventory_type: inventory, status, keyword: keyword || undefined, page, size: PAGE_SIZE }),
      sellerProductService.listMyProducts({ inventory_type: 'DIRECT_SALE', size: 1 }),
      sellerProductService.listMyProducts({ inventory_type: 'CONSIGNMENT', size: 1 }),
    ])
      .then(([list, direct, consign]) => {
        if (!active) return
        setRows(list.data)
        setTotalPages(list.pagination.total_pages)
        setCounts({ DIRECT_SALE: direct.pagination.total_items, CONSIGNMENT: consign.pagination.total_items })
        setError(null)
        setLoading(false)
      })
      .catch((cause) => {
        if (!active) return
        setError(getErrorMessage(cause))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [inventory, status, keyword, page, reloadKey])

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
    if (!('page' in changes)) next.delete('page')
    setLoading(true)
    setParams(next)
  }

  function submitSearch(e: FormEvent) {
    e.preventDefault()
    update({ q: draft.trim() || undefined })
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-10 sm:px-8 lg:px-16">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <Eyebrow>KHO NGƯỜI BÁN</Eyebrow>
            <h1 className="bm-ui-title text-3xl text-stone-50">Kho của tôi</h1>
            <p className="max-w-2xl text-sm text-stone-400">
              Mỗi sản phẩm phải được bộ phận kiểm duyệt phê duyệt trước khi vào kho. Kho Bày Bán và Kho Ký Gửi độc lập, không chuyển qua lại được.
            </p>
          </div>
          <Link to={`/seller/inventory/new?kho=${inventory}`} className="nx-gold inline-flex min-h-10 shrink-0 items-center gap-2 self-start px-5 sm:self-auto">
            <Icon name="add" className="text-lg!" /> Thêm sản phẩm
          </Link>
        </header>

        {notice && (
          <div role="status" className="rounded-xl border border-amber-300/30 bg-amber-300/[0.07] px-4 py-3 text-sm text-amber-200">
            {notice}
          </div>
        )}

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" aria-label="Loại kho" className="flex gap-1 rounded-xl border border-white/5 bg-[#061b2a] p-1">
            {(['DIRECT_SALE', 'CONSIGNMENT'] as InventoryType[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={inventory === key}
                onClick={() => update({ kho: key === 'DIRECT_SALE' ? undefined : key, status: undefined })}
                className={`flex min-h-9 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
                  inventory === key ? 'bg-amber-300/10 text-amber-300' : 'text-stone-400 hover:text-stone-100'
                }`}
              >
                {INVENTORY_LABEL[key]}
                <span className="rounded-full bg-white/5 px-2 text-[0.6875rem] tabular-nums">{counts[key] ?? '–'}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form role="search" onSubmit={submitSearch} className="relative">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-stone-500" />
              <input
                type="search"
                value={draft}
                maxLength={100}
                onChange={(e) => setDraft(e.target.value)}
                aria-label="Tìm theo tên sản phẩm"
                placeholder="Tên sản phẩm…"
                className={`${selectCls} w-60 pl-9`}
              />
            </form>
            <select aria-label="Lọc theo trạng thái duyệt" value={status ?? ''} onChange={(e) => update({ status: e.target.value || undefined })} className={selectCls}>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.label} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {inventory === 'CONSIGNMENT' && (
          <p className="rounded-xl border border-white/5 bg-[#061b2a] px-4 py-3 text-xs leading-5 text-stone-400">
            Sản phẩm đã duyệt trong Kho Ký Gửi chưa phải là đang đấu giá. Để đưa ra đấu giá, bạn cần đăng ký dịch vụ ký gửi Online hoặc Premium
            (sẽ có ở bản sau).
          </p>
        )}

        {error ? (
          <div role="alert" className={`flex flex-col items-start gap-3 ${reviewCard}`}>
            <p className="text-sm text-red-300">Không tải được kho. {error}</p>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="nx-ghost min-h-9 px-4 text-xs!">
              Thử lại
            </button>
          </div>
        ) : loading ? (
          <p className="text-sm text-stone-400">Đang tải kho…</p>
        ) : rows.length === 0 ? (
          <div className={`text-center ${reviewCard}`}>
            <Icon name="inventory_2" className="text-4xl! text-stone-600" />
            <p className="mt-2 text-sm text-stone-400">
              {status || keyword ? 'Không có sản phẩm nào khớp bộ lọc.' : `${INVENTORY_LABEL[inventory]} chưa có sản phẩm nào.`}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((row) => {
              const editable = row.status !== 'PENDING_REVIEW' && row.revision_status !== 'PENDING_REVIEW' && !row.locked_reason
              return (
                <li key={row.product_id} className="flex flex-col gap-4 rounded-xl border border-white/5 bg-[#061b2a] p-4 md:flex-row md:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    {row.cover_url ? (
                      <Photo url={row.cover_url} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="size-14 shrink-0 rounded-lg bg-[#0a2537]" />
                    )}
                    <div className="min-w-0">
                      <Link to={`/seller/inventory/${encodeURIComponent(row.product_id)}`} className="block truncate text-sm font-bold text-stone-50 hover:text-amber-300">
                        {row.name}
                      </Link>
                      <p className="text-[0.6875rem] text-stone-500">{row.category_name}</p>
                      <div className="mt-1.5">
                        <ProductStatusChips status={row.status} submissionNo={row.submission_no} revisionStatus={row.revision_status} locked={row.locked_reason != null} />
                      </div>
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs md:w-80 md:shrink-0">
                    {row.price != null && (
                      <>
                        <dt className="text-stone-500">Giá bán</dt>
                        <dd className="text-right font-semibold text-stone-100 md:text-left">{formatDong(row.price)}</dd>
                      </>
                    )}
                    <dt className="text-stone-500">Số lượng</dt>
                    <dd className="text-right text-stone-200 md:text-left">{formatCount(row.quantity)}</dd>
                    <dt className="text-stone-500">Cập nhật</dt>
                    <dd className="text-right text-stone-200 md:text-left">{formatViDateTime(row.updated_at)}</dd>
                  </dl>
                  <div className="flex shrink-0 items-center justify-end gap-2 md:w-52">
                    <Link to={`/seller/inventory/${encodeURIComponent(row.product_id)}`} className="nx-ghost inline-flex min-h-9 items-center px-4 text-xs!">
                      Xem
                    </Link>
                    {editable && (
                      <Link to={`/seller/inventory/${encodeURIComponent(row.product_id)}/edit`} className="nx-gold inline-flex min-h-9 items-center px-4 text-xs!">
                        {row.status === 'REJECTED' ? 'Sửa và gửi lại' : 'Chỉnh sửa'}
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <Pagination page={page} totalPages={totalPages} onChange={(next) => update({ page: String(next) })} />
      </main>
      <Footer />
    </div>
  )
}
