import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { ApprovalBadge, FinanceFooter, Money, PayoutAction, PayoutSourceChip, PayoutStatusPill } from '../../../components/staff/finance/FinancePanels'
import { financeCard } from '../../../components/staff/finance/financeStyles'
import { getErrorMessage } from '../../../services/apiError'
import { financeService } from '../../../services/financeService'
import type { PayoutListResponse, PayoutSource, PayoutStatusFilter } from '../../../types/finance'

const PAGE_SIZE = 10
/** Chờ người dùng ngừng gõ rồi mới tìm */
const SEARCH_DEBOUNCE_MS = 350

const TABS: { value: PayoutStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'ELIGIBLE', label: 'Đủ điều kiện' },
  { value: 'PENDING_APPROVAL', label: 'Chờ duyệt' },
  { value: 'ON_HOLD', label: 'Đang giữ' },
  { value: 'RELEASED', label: 'Đã giải ngân' },
]
const SOURCES: { value: PayoutSource; label: string }[] = [
  { value: 'AUCTION', label: 'Đấu giá' },
  { value: 'DIRECT_SALE', label: 'Bán trực tiếp' },
]

const isTab = (v: string | null): v is PayoutStatusFilter => TABS.some((t) => t.value === v)
const isSource = (v: string | null): v is PayoutSource => SOURCES.some((s) => s.value === v)

const vnTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false })
const vnDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })

/** Màn Giải ngân: lọc theo trạng thái / nguồn / từ khóa, phê duyệt và giải ngân tiền bán hàng cho người bán. */
export function StaffFinancePayoutsPage() {
  const [params, setParams] = useSearchParams()
  const status: PayoutStatusFilter = isTab(params.get('status')) ? (params.get('status') as PayoutStatusFilter) : 'ALL'
  const sourceParam = params.get('source')
  const source = isSource(sourceParam) ? sourceParam : undefined
  const q = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [draft, setDraft] = useState(q)
  const [data, setData] = useState<PayoutListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Lần tải gần nhất đã xong — khác với yêu cầu hiện tại nghĩa là đang tải */
  const [doneKey, setDoneKey] = useState('')
  const [tick, setTick] = useState(0)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  /** Đổi bộ lọc thì về trang 1 */
  const update = useCallback(
    (changes: Record<string, string | undefined>) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v)
            else next.delete(k)
          }
          if (!('page' in changes)) next.delete('page')
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  // Ô tìm kiếm trên thanh trên cùng đổi ?q= thì đồng bộ vào ô tìm kiếm của trang
  const [syncedQ, setSyncedQ] = useState(q)
  if (q !== syncedQ) {
    setSyncedQ(q)
    setDraft(q)
  }

  useEffect(() => {
    const value = draft.trim()
    if (value === q) return
    const id = window.setTimeout(() => update({ q: value || undefined }), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(id)
  }, [draft, q, update])

  useEffect(() => {
    let active = true
    const key = `${status}|${source}|${q}|${page}|${tick}`
    financeService
      .listPayouts({ status, source, q: q || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setDoneKey(key))
    return () => {
      active = false
    }
  }, [status, source, q, page, tick])

  const loading = doneKey !== `${status}|${source}|${q}|${page}|${tick}`
  const rows = data?.data ?? []
  const pg = data?.pagination
  const from = pg && pg.total_items ? (pg.page - 1) * pg.size + 1 : 0
  const to = pg ? Math.min(pg.page * pg.size, pg.total_items) : 0
  const filtered = status !== 'ALL' || !!source || !!q

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Giải ngân</h1>
        <p className="mt-1 max-w-3xl text-base text-luna-body">
          Quản lý, thẩm định điều kiện và phê duyệt giải ngân tiền bán hàng cho người bán.
        </p>
      </header>

      <section aria-label="Bộ lọc" className={`${financeCard} flex flex-wrap items-center gap-3 p-3`}>
        <div role="tablist" aria-label="Trạng thái" className="flex min-w-0 max-w-full gap-1 overflow-x-auto">
          {TABS.map((t) => {
            const active = status === t.value
            const count = data?.counts[t.value]
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => update({ status: t.value === 'ALL' ? undefined : t.value })}
                className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg border px-4 text-base transition ${
                  active
                    ? 'border-luna-primary/40 bg-luna-primary/10 font-semibold text-luna-primary'
                    : 'border-transparent text-luna-body hover:bg-white/[0.03] hover:text-luna-text'
                }`}
              >
                {t.label}
                {count !== undefined && <span className="tabular-nums"> ({String(count).padStart(2, '0')})</span>}
              </button>
            )
          })}
        </div>
        <div className="ml-auto flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <label className="relative inline-flex items-center">
            <span className="sr-only">Lọc theo nguồn</span>
            <select
              value={source ?? ''}
              onChange={(e) => update({ source: e.target.value || undefined })}
              className="h-11 w-full appearance-none rounded-lg border border-white/5 bg-luna-bg pl-4 pr-10 text-base text-luna-text focus:border-luna-primary/60 focus:outline-none sm:w-48"
            >
              <option value="">Tất cả nguồn</option>
              {SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <Icon name="expand_more" className="pointer-events-none absolute right-3 text-xl text-luna-muted" />
          </label>
          <label className="relative flex items-center sm:w-64">
            <span className="sr-only">Tìm theo người bán, sản phẩm</span>
            <Icon name="search" className="pointer-events-none absolute left-3 text-xl text-luna-muted" />
            <input
              type="search"
              value={draft}
              maxLength={100}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Tìm theo người bán, sản phẩm…"
              className="h-11 w-full rounded-lg border border-white/5 bg-luna-bg pl-10 pr-3 text-base text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
            />
          </label>
        </div>
      </section>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được danh sách giải ngân. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      {data && rows.length === 0 ? (
        <section className={`${financeCard} flex flex-col items-center gap-3 px-6 py-14 text-center`}>
          <span className="grid size-20 place-items-center rounded-full border border-white/5 bg-luna-bg">
            <Icon name="account_balance_wallet" className="text-4xl! text-luna-muted" />
          </span>
          <h2 className="mt-2 text-2xl font-bold text-luna-text sm:text-[1.75rem]">Chưa có khoản giải ngân nào</h2>
          <p className="max-w-lg text-base leading-7 text-luna-body">
            {filtered
              ? 'Không tìm thấy dữ liệu giải ngân phù hợp với bộ lọc hiện tại. Thử chọn điều kiện lọc khác hoặc xóa từ khóa tìm kiếm.'
              : 'Các khoản tiền bán hàng sẽ xuất hiện ở đây khi đơn hàng hoàn tất.'}
          </p>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setDraft('')
                update({ status: undefined, source: undefined, q: undefined })
              }}
              className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
            >
              <Icon name="filter_alt_off" className="text-lg" /> Xóa bộ lọc
            </button>
          )}
        </section>
      ) : (
        <section aria-label="Danh sách khoản giải ngân" aria-busy={loading} className={`${financeCard} overflow-hidden`}>
          {!data ? (
            <div className="flex flex-col gap-3 p-6">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
              ))}
            </div>
          ) : (
            <>
              {/* Mobile: thẻ */}
              <ul className={`flex flex-col lg:hidden ${loading ? 'opacity-60' : ''}`}>
                {rows.map((item) => (
                  <li key={item.payout_id} className="flex flex-col gap-3 border-b border-white/5 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-medium text-luna-text">{item.seller_name}</p>
                        <p className="mt-0.5 line-clamp-1 text-sm text-luna-muted">{item.product_name}</p>
                      </div>
                      <PayoutStatusPill status={item.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-luna-muted">
                      <PayoutSourceChip source={item.source} />
                      <span>
                        Tổng <Money value={item.gross_amount} className="text-luna-text" /> · Phí <Money value={item.platform_fee} className="text-luna-text" />
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <Money value={item.net_amount} className="text-lg font-bold text-luna-text" unitClassName="text-xs text-luna-muted" />
                        <ApprovalBadge item={item} />
                      </span>
                      <PayoutAction item={item} />
                    </div>
                  </li>
                ))}
              </ul>

              <div className={`hidden overflow-x-auto lg:block ${loading ? 'opacity-60' : ''}`}>
                <table className="w-full min-w-[1080px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/5 bg-luna-bg/50 text-xs font-semibold uppercase tracking-[0.08em] text-luna-muted">
                      <th scope="col" className="py-4 pl-6 pr-3 font-semibold">Người bán</th>
                      <th scope="col" className="px-3 py-4 font-semibold">Nguồn</th>
                      <th scope="col" className="px-3 py-4 text-right font-semibold">Tổng giá trị</th>
                      <th scope="col" className="px-3 py-4 text-right font-semibold">Phí</th>
                      <th scope="col" className="px-3 py-4 text-right font-semibold">Thực nhận</th>
                      <th scope="col" className="px-3 py-4 font-semibold">Đủ điều kiện từ</th>
                      <th scope="col" className="px-3 py-4 text-center font-semibold">Trạng thái</th>
                      <th scope="col" className="py-4 pl-3 pr-6 text-right font-semibold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => (
                      <tr key={item.payout_id} className="border-b border-white/5 transition hover:bg-white/[0.02]">
                        <td className="py-5 pl-6 pr-3">
                          <p className="text-base font-medium text-luna-text">{item.seller_name}</p>
                          <p className="mt-0.5 line-clamp-1 max-w-56 text-sm text-luna-muted">{item.product_name}</p>
                        </td>
                        <td className="px-3 py-5">
                          <PayoutSourceChip source={item.source} />
                        </td>
                        <td className="px-3 py-5 text-right">
                          <Money value={item.gross_amount} className="text-base text-luna-text" unitClassName="text-xs text-luna-muted" />
                        </td>
                        <td className="px-3 py-5 text-right">
                          <Money value={item.platform_fee} className="text-base text-luna-muted" unitClassName="text-xs text-luna-muted" />
                        </td>
                        <td className="px-3 py-5 text-right">
                          <span className="inline-flex items-center justify-end gap-2">
                            <ApprovalBadge item={item} />
                            <Money value={item.net_amount} className="text-base font-bold text-luna-text" unitClassName="text-xs text-luna-muted" />
                          </span>
                        </td>
                        <td className="px-3 py-5 font-mono text-sm leading-5 text-luna-body">
                          {item.eligible_at ? (
                            <time dateTime={item.eligible_at}>
                              {vnTime.format(new Date(item.eligible_at))}
                              <br />
                              {vnDate.format(new Date(item.eligible_at))}
                            </time>
                          ) : (
                            <span className="text-luna-muted">--</span>
                          )}
                        </td>
                        <td className="px-3 py-5 text-center">
                          <PayoutStatusPill status={item.status} />
                        </td>
                        <td className="py-5 pl-3 pr-6 text-right">
                          <PayoutAction item={item} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-base text-luna-body">
                  Hiển thị{' '}
                  <b className="tabular-nums text-luna-text">
                    {from}–{to}
                  </b>{' '}
                  / <b className="tabular-nums text-luna-text">{pg?.total_items ?? 0}</b> khoản giải ngân
                </p>
                {pg && <Pagination page={pg.page} totalPages={pg.total_pages} onChange={(p) => update({ page: p > 1 ? String(p) : undefined })} />}
              </div>
            </>
          )}
        </section>
      )}

      <FinanceFooter />

    </div>
  )
}
