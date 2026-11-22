import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Eyebrow } from '../../../components/common/Eyebrow'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { ReviewHistoryTable } from '../../../components/staff/review/ReviewHistoryTable'
import { reviewCard } from '../../../components/staff/review/reviewStyles'
import { getErrorMessage } from '../../../services/apiError'
import { reviewTaskService } from '../../../services/reviewTaskService'
import type { InventoryType, ReviewHistoryParams, ReviewHistoryResponse, ReviewRequestType } from '../../../types/reviewTask'
import { INVENTORY_LABEL, REQUEST_TYPE_LABEL } from '../../../utils/reviewCriteria'

const PAGE_SIZE = 10
const DAY = 86_400_000
const VN_OFFSET = 7 * 3_600_000

const fieldCls =
  'h-10 w-full rounded-lg border border-white/5 bg-luna-bg px-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none [color-scheme:dark]'

/** yyyy-MM-dd (giờ Việt Nam) -> ISO của 00:00 ngày đó; chuỗi sai -> undefined */
function vnDayStart(day: string): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return undefined
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - VN_OFFSET).toISOString()
}

function readFilters(params: URLSearchParams) {
  const result = params.get('kq')
  const type = params.get('loai')
  const kho = params.get('kho')
  return {
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    q: params.get('q') ?? '',
    result: result === 'APPROVED' || result === 'REJECTED' ? (result as 'APPROVED' | 'REJECTED') : undefined,
    type: type === 'CREATE' || type === 'EDIT' ? (type as ReviewRequestType) : undefined,
    inventory: kho === 'DIRECT_SALE' || kho === 'CONSIGNMENT' ? (kho as InventoryType) : undefined,
    page: Math.max(1, Number(params.get('page')) || 1),
  }
}

function toQuery(f: ReturnType<typeof readFilters>): ReviewHistoryParams {
  // "Đến ngày" tính trọn ngày đó: lấy trước 00:00 của ngày kế tiếp
  const end = f.to ? vnDayStart(f.to) : undefined
  return {
    decided_from: f.from ? vnDayStart(f.from) : undefined,
    decided_to: end ? new Date(Date.parse(end) + DAY).toISOString() : undefined,
    keyword: f.q || undefined,
    result: f.result,
    request_type: f.type,
    inventory_type: f.inventory,
    page: f.page,
    size: PAGE_SIZE,
  }
}

function Field({ label, htmlFor, className = '', children }: { label: string; htmlFor: string; className?: string; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-xs font-semibold text-luna-muted">
        {label}
      </label>
      {children}
    </div>
  )
}

/** Lịch sử các hồ sơ chính staff đang đăng nhập đã phê duyệt / không duyệt, kèm bộ lọc. */
export function StaffReviewHistoryPage() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const [draftQ, setDraftQ] = useState(filters.q)
  const [result, setResult] = useState<ReviewHistoryResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const query = JSON.stringify(toQuery(filters))

  useEffect(() => {
    let active = true
    reviewTaskService
      .listMyReviewHistory(JSON.parse(query) as ReviewHistoryParams)
      .then((res) => {
        if (!active) return
        setResult(res)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [query])

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in changes)) next.delete('page')
    setResult(null)
    setParams(next)
  }

  function submitSearch(e: FormEvent) {
    e.preventDefault()
    update({ q: draftQ.trim() || undefined })
  }

  const activeCount = [filters.q, filters.result, filters.type, filters.inventory, filters.from, filters.to].filter(Boolean).length
  const dateInvalid = !!filters.from && !!filters.to && filters.from > filters.to

  return (
    <>
      <header className="flex flex-col gap-2">
        <Eyebrow>REVIEW · LỊCH SỬ</Eyebrow>
        <h1 className="bm-ui-title text-3xl text-luna-text">Lịch sử duyệt</h1>
        <p className="text-sm text-luna-muted">Các hồ sơ bạn đã phê duyệt hoặc trả về người bán. Mở "Xem lại biên bản" để xem chi tiết từng lượt.</p>
      </header>

      <section aria-label="Bộ lọc" className="rounded-xl border border-white/5 bg-luna-surface p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <Field label="Tìm kiếm" htmlFor="hist-q" className="sm:col-span-2 lg:col-span-6">
            <form role="search" onSubmit={submitSearch} className="relative">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
              <input
                id="hist-q"
                type="search"
                value={draftQ}
                maxLength={100}
                onChange={(e) => setDraftQ(e.target.value)}
                onBlur={() => draftQ.trim() !== filters.q && update({ q: draftQ.trim() || undefined })}
                placeholder="Tên sản phẩm, người gửi…"
                className={`${fieldCls} pl-9`}
              />
            </form>
          </Field>
          <Field label="Từ ngày" htmlFor="hist-from" className="lg:col-span-3">
            <input
              id="hist-from"
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => update({ from: e.target.value || undefined })}
              className={fieldCls}
            />
          </Field>
          <Field label="Đến ngày" htmlFor="hist-to" className="lg:col-span-3">
            <input
              id="hist-to"
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => update({ to: e.target.value || undefined })}
              className={fieldCls}
            />
          </Field>
          <Field label="Kết quả" htmlFor="hist-result" className="lg:col-span-3">
            <select id="hist-result" value={filters.result ?? ''} onChange={(e) => update({ kq: e.target.value || undefined })} className={fieldCls}>
              <option value="">Mọi kết quả</option>
              <option value="APPROVED">Phê duyệt</option>
              <option value="REJECTED">Không đạt</option>
            </select>
          </Field>
          <Field label="Loại hồ sơ" htmlFor="hist-type" className="lg:col-span-3">
            <select id="hist-type" value={filters.type ?? ''} onChange={(e) => update({ loai: e.target.value || undefined })} className={fieldCls}>
              <option value="">Mọi loại hồ sơ</option>
              <option value="CREATE">{REQUEST_TYPE_LABEL.CREATE}</option>
              <option value="EDIT">{REQUEST_TYPE_LABEL.EDIT}</option>
            </select>
          </Field>
          <Field label="Kho" htmlFor="hist-kho" className="lg:col-span-3">
            <select id="hist-kho" value={filters.inventory ?? ''} onChange={(e) => update({ kho: e.target.value || undefined })} className={fieldCls}>
              <option value="">Mọi kho</option>
              <option value="DIRECT_SALE">{INVENTORY_LABEL.DIRECT_SALE}</option>
              <option value="CONSIGNMENT">{INVENTORY_LABEL.CONSIGNMENT}</option>
            </select>
          </Field>
          <div className="flex items-end lg:col-span-3">
            <button
              type="button"
              disabled={activeCount === 0}
              onClick={() => {
                setDraftQ('')
                setResult(null)
                setParams(new URLSearchParams())
              }}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-white/5 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10 disabled:cursor-not-allowed disabled:text-luna-line disabled:hover:bg-transparent"
            >
              <Icon name="filter_alt_off" className="text-lg!" /> Xoá bộ lọc
            </button>
          </div>
        </div>
        {dateInvalid && (
          <p role="alert" className="mt-3 text-sm text-luna-danger">
            "Từ ngày" phải trước hoặc bằng "Đến ngày".
          </p>
        )}
      </section>

      {result && !error && (
        <p className="text-sm text-luna-muted">
          Tìm thấy <b className="text-luna-text">{result.pagination.total_items}</b> hồ sơ
          {activeCount > 0 && ` · đang áp dụng ${activeCount} bộ lọc`}
        </p>
      )}

      {error ? (
        <div role="alert" className={`text-sm text-luna-danger ${reviewCard}`}>Không tải được lịch sử. {error}</div>
      ) : !result ? (
        <p className="text-sm text-luna-muted">Đang tải…</p>
      ) : result.data.length === 0 ? (
        <div className={`text-center ${reviewCard}`}>
          <Icon name="search_off" className="text-4xl! text-luna-line" />
          <p className="mt-2 text-sm text-luna-muted">{activeCount > 0 ? 'Không có hồ sơ nào khớp bộ lọc.' : 'Bạn chưa duyệt hồ sơ nào.'}</p>
        </div>
      ) : (
        <ReviewHistoryTable rows={result.data} showDate />
      )}

      {result && <Pagination page={filters.page} totalPages={result.pagination.total_pages} onChange={(next) => update({ page: String(next) })} />}
    </>
  )
}
