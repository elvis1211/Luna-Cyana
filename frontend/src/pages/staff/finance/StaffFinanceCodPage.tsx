import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { Pagination } from '../../../components/common/Pagination'
import { FinanceFooter, Money } from '../../../components/staff/finance/FinancePanels'
import { financeCard, financePill } from '../../../components/staff/finance/financeStyles'
import { getErrorMessage } from '../../../services/apiError'
import { financeService } from '../../../services/financeService'
import { useAuth } from '../../../state/authStore'
import type { CodListResponse, CodOrder, CodTab } from '../../../types/finance'
import { formatCount, formatDong } from '../../../utils/format'
import { hasPermission } from '../../../utils/permissions'

const PAGE_SIZE = 10
const SEARCH_DEBOUNCE_MS = 350

const TABS: { value: CodTab; label: string }[] = [
  { value: 'PENDING', label: 'Chưa đối soát' },
  { value: 'RECONCILED', label: 'Đã đối soát' },
]

/** yyyy-mm-dd theo giờ Việt Nam */
const isoDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d)
const vnDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })
const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** Mặc định: từ đầu tháng tới hôm nay */
function defaultRange() {
  const today = isoDay(new Date())
  return { from: `${today.slice(0, 8)}01`, to: today }
}

/** Màn Đối soát COD: xác nhận tiền thu hộ đơn vị vận chuyển đã chuyển về, theo từng đơn. */
export function StaffFinanceCodPage() {
  const { user } = useAuth()
  const canConfirm = hasPermission(user, 'PAYOUT.APPROVE')
  const [params, setParams] = useSearchParams()
  const tab: CodTab = params.get('tab') === 'RECONCILED' ? 'RECONCILED' : 'PENDING'
  const fallback = defaultRange()
  const from = isDay(params.get('from')) ? params.get('from')! : fallback.from
  const to = isDay(params.get('to')) ? params.get('to')! : fallback.to
  const q = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const filterKey = `${tab}|${from}|${to}|${q}`

  const [draft, setDraft] = useState(q)
  const [syncedQ, setSyncedQ] = useState(q)
  if (q !== syncedQ) {
    setSyncedQ(q)
    setDraft(q)
  }
  const [data, setData] = useState<CodListResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [doneKey, setDoneKey] = useState('')
  const [tick, setTick] = useState(0)
  /** Đơn đã chọn (giữ qua các trang, xóa khi đổi bộ lọc) */
  const [selected, setSelected] = useState<Map<string, CodOrder>>(new Map())
  const [selectionKey, setSelectionKey] = useState(filterKey)
  if (selectionKey !== filterKey) {
    setSelectionKey(filterKey)
    setSelected(new Map())
  }
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const reload = useCallback(() => setTick((t) => t + 1), [])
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

  useEffect(() => {
    const value = draft.trim()
    if (value === q) return
    const id = window.setTimeout(() => update({ q: value || undefined }), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(id)
  }, [draft, q, update])

  const requestKey = `${filterKey}|${page}|${tick}`
  useEffect(() => {
    let active = true
    financeService
      .listCodOrders({ tab, from, to, q: q || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setDoneKey(requestKey))
    return () => {
      active = false
    }
  }, [tab, from, to, q, page, requestKey])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(id)
  }, [notice])

  const loading = doneKey !== requestKey
  const rows = data?.data ?? []
  const pg = data?.pagination
  const selectable = tab === 'PENDING' && canConfirm
  const pageSelectable = rows.filter((o) => o.status === 'PENDING')
  const pageChecked = pageSelectable.filter((o) => selected.has(o.order_id)).length
  const allChecked = pageSelectable.length > 0 && pageChecked === pageSelectable.length
  const headerRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (headerRef.current) headerRef.current.indeterminate = pageChecked > 0 && !allChecked
  }, [pageChecked, allChecked])

  const selectedTotal = [...selected.values()].reduce((sum, o) => sum + o.received_amount, 0)
  const from1 = pg && pg.total_items ? (pg.page - 1) * pg.size + 1 : 0
  const to1 = pg ? Math.min(pg.page * pg.size, pg.total_items) : 0

  function toggle(order: CodOrder) {
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(order.order_id)) next.delete(order.order_id)
      else next.set(order.order_id, order)
      return next
    })
  }
  function toggleAll() {
    setSelected((prev) => {
      const next = new Map(prev)
      pageSelectable.forEach((o) => (allChecked ? next.delete(o.order_id) : next.set(o.order_id, o)))
      return next
    })
  }

  async function confirm() {
    setBusy(true)
    setActionError(null)
    try {
      const result = await financeService.reconcileCodOrders([...selected.keys()])
      setConfirming(false)
      setSelected(new Map())
      setNotice(`Đã đối soát ${formatCount(result.reconciled_count)} đơn · ${formatDong(result.reconciled_amount)}.`)
      reload()
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`flex flex-col gap-8 ${selected.size ? 'pb-28' : ''}`}>
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Đối soát COD</h1>
        <p className="mt-1 text-base text-luna-body">Xác nhận tiền thu hộ từ đơn vị vận chuyển.</p>
      </header>

      <section aria-label="Bộ lọc" className={`${financeCard} flex flex-wrap items-center gap-3 p-3`}>
        <div role="tablist" aria-label="Trạng thái đối soát" className="inline-flex rounded-lg bg-luna-bg p-1">
          {TABS.map((t) => {
            const active = tab === t.value
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => update({ tab: t.value === 'PENDING' ? undefined : t.value })}
                className={`min-h-10 whitespace-nowrap rounded-md px-4 text-base transition ${
                  active ? 'bg-luna-primary/10 font-semibold text-luna-primary' : 'text-luna-body hover:text-luna-text'
                }`}
              >
                {t.label}
                {data && <span className="tabular-nums"> ({data.counts[t.value]})</span>}
              </button>
            )
          })}
        </div>
        <div className="ml-auto flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <fieldset className="flex h-11 items-center gap-2 rounded-lg border border-white/5 bg-luna-bg px-3 text-sm text-luna-text">
            <legend className="sr-only">Khoảng ngày giao</legend>
            <Icon name="calendar_today" className="text-lg text-luna-muted" />
            <label className="sr-only" htmlFor="cod-from">Từ ngày</label>
            <input
              id="cod-from"
              type="date"
              value={from}
              max={to}
              onChange={(e) => e.target.value && update({ from: e.target.value })}
              className="min-w-0 bg-transparent tabular-nums [color-scheme:dark] focus:outline-none"
            />
            <span aria-hidden className="text-luna-muted">–</span>
            <label className="sr-only" htmlFor="cod-to">Đến ngày</label>
            <input
              id="cod-to"
              type="date"
              value={to}
              min={from}
              onChange={(e) => e.target.value && update({ to: e.target.value })}
              className="min-w-0 bg-transparent tabular-nums [color-scheme:dark] focus:outline-none"
            />
          </fieldset>
          <label className="relative flex items-center sm:w-72">
            <span className="sr-only">Tìm theo mã vận đơn, người bán</span>
            <Icon name="search" className="pointer-events-none absolute left-3 text-xl text-luna-muted" />
            <input
              type="search"
              value={draft}
              maxLength={100}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Tìm theo mã vận đơn, người bán…"
              className="h-11 w-full rounded-lg border border-white/5 bg-luna-bg pl-10 pr-3 text-base text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
            />
          </label>
        </div>
      </section>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được danh sách đơn COD. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Danh sách đơn COD" aria-busy={loading} className={`${financeCard} overflow-hidden`}>
        {!data ? (
          <div className="flex flex-col gap-3 p-6">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-white/[0.03]" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="flex flex-col items-center gap-3 px-6 py-14 text-center text-base text-luna-body">
            <Icon name={tab === 'PENDING' ? 'task_alt' : 'receipt_long'} className="text-4xl! text-luna-primary" />
            {tab === 'PENDING' ? 'Không còn đơn COD nào chờ đối soát trong khoảng thời gian này.' : 'Chưa có đơn COD nào được đối soát trong khoảng thời gian này.'}
          </p>
        ) : (
          <>
            <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead>
                  <tr className="text-xs font-semibold uppercase tracking-[0.08em] text-luna-muted">
                    {selectable && (
                      <th scope="col" className="w-14 py-4 pl-6 pr-2">
                        <input
                          ref={headerRef}
                          type="checkbox"
                          checked={allChecked}
                          disabled={pageSelectable.length === 0}
                          onChange={toggleAll}
                          aria-label="Chọn tất cả đơn hợp lệ trên trang"
                          className="size-5 accent-luna-primary"
                        />
                      </th>
                    )}
                    <th scope="col" className={`py-4 pr-3 font-semibold ${selectable ? '' : 'pl-6'}`}>Mã vận đơn</th>
                    <th scope="col" className="px-3 py-4 font-semibold">Người bán</th>
                    <th scope="col" className="px-3 py-4 font-semibold">Ngày giao</th>
                    <th scope="col" className="px-3 py-4 text-right font-semibold">Tiền thu hộ</th>
                    <th scope="col" className="px-3 py-4 text-right font-semibold">Tiền nhận từ ĐVVC</th>
                    <th scope="col" className="px-3 py-4 text-right font-semibold">Chênh lệch</th>
                    <th scope="col" className="py-4 pl-3 pr-6 text-center font-semibold">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o, i) => {
                    const diff = o.received_amount - o.cod_amount
                    const mismatch = o.status === 'MISMATCH'
                    const checked = selected.has(o.order_id)
                    return (
                      <tr
                        key={o.order_id}
                        className={`border-t border-white/5 ${mismatch ? 'bg-luna-danger-fill/25' : checked ? 'bg-luna-primary/[0.04]' : i % 2 ? 'bg-luna-card/40' : ''}`}
                      >
                        {selectable && (
                          <td className="py-4 pl-6 pr-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={mismatch}
                              onChange={() => toggle(o)}
                              aria-label={mismatch ? `Đơn của ${o.seller_name} đang lệch tiền, không thể chọn` : `Chọn đơn ${o.tracking_code}`}
                              className="size-5 accent-luna-primary disabled:opacity-30"
                            />
                          </td>
                        )}
                        <td className={`py-4 pr-3 ${selectable ? '' : 'pl-6'}`}>
                          <p className="font-mono text-sm text-luna-body">{o.tracking_code}</p>
                          <p className="text-xs text-luna-muted">{o.carrier}</p>
                        </td>
                        <td className="px-3 py-4 text-base text-luna-text">{o.seller_name}</td>
                        <td className="px-3 py-4 tabular-nums text-luna-muted">{vnDate.format(new Date(o.delivered_at))}</td>
                        <td className="px-3 py-4 text-right">
                          <Money value={o.cod_amount} className="text-base text-luna-text" unitClassName="ml-0! text-xs text-luna-muted" />
                        </td>
                        <td className="px-3 py-4 text-right">
                          <Money value={o.received_amount} className="text-base text-luna-text" unitClassName="ml-0! text-xs text-luna-muted" />
                        </td>
                        <td className="px-3 py-4 text-right">
                          {diff === 0 ? (
                            <span className="text-luna-muted">0đ</span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1.5 text-luna-danger"
                              title={`${o.carrier} chuyển ${diff < 0 ? 'thiếu' : 'thừa'} ${formatDong(Math.abs(diff))} — cần xác minh với đơn vị vận chuyển`}
                            >
                              {diff < 0 ? '−' : '+'}
                              {formatDong(Math.abs(diff))}
                              <Icon name="error" className="text-lg" />
                            </span>
                          )}
                        </td>
                        <td className="py-4 pl-3 pr-6 text-center">
                          <CodStatus status={o.status} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-4 border-t border-white/5 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-luna-muted">
                Hiển thị {from1}–{to1} / {pg?.total_items ?? 0} đơn COD {tab === 'PENDING' ? 'chưa đối soát' : 'đã đối soát'}
              </p>
              {pg && <Pagination page={pg.page} totalPages={pg.total_pages} onChange={(p) => update({ page: p > 1 ? String(p) : undefined })} />}
            </div>
          </>
        )}
      </section>

      {tab === 'PENDING' && rows.some((o) => o.status === 'MISMATCH') && (
        <p className="-mt-4 flex items-start gap-2 text-sm text-luna-muted">
          <Icon name="info" className="mt-0.5 text-base" />
          Đơn lệch tiền không thể xác nhận cùng các đơn khác — cần xác minh với đơn vị vận chuyển trước.
        </p>
      )}

      <FinanceFooter />

      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/5 bg-luna-surface/95 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p className="text-lg font-bold text-luna-text">
              Đã chọn {formatCount(selected.size)} đơn ·{' '}
              <Money value={selectedTotal} className="text-xl text-luna-primary" unitClassName="ml-0! text-sm" />
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setSelected(new Map())}
                className="min-h-11 flex-1 rounded-lg border border-white/10 px-4 text-sm font-semibold text-luna-body transition hover:text-luna-text sm:flex-none"
              >
                Bỏ chọn
              </button>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="nx-gold inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap px-6 sm:flex-none sm:text-base!"
              >
                <Icon name="check" className="text-xl!" /> Xác nhận đã nhận tiền
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div role="status" className="fixed bottom-6 right-6 z-40 flex max-w-sm items-start gap-2 rounded-xl border border-luna-primary/30 bg-luna-card px-4 py-3 text-sm text-luna-text shadow-[0_16px_40px_rgb(1_10_17/0.6)]">
          <Icon name="check_circle" className="mt-px text-lg text-luna-primary" />
          {notice}
        </div>
      )}

      {confirming && (
        <ConfirmReconcileDialog
          count={selected.size}
          total={selectedTotal}
          busy={busy}
          error={actionError}
          onCancel={() => {
            setConfirming(false)
            setActionError(null)
          }}
          onConfirm={() => void confirm()}
        />
      )}
    </div>
  )
}

function CodStatus({ status }: { status: CodOrder['status'] }) {
  if (status === 'MISMATCH') return <span className={`${financePill} border-luna-danger bg-luna-danger/80 text-white`}>Lệch tiền</span>
  if (status === 'RECONCILED') return <span className={`${financePill} border-luna-primary/40 bg-luna-primary/10 text-luna-primary`}>Đã đối soát</span>
  return <span className={`${financePill} whitespace-nowrap border-luna-danger/30 bg-luna-danger-fill/60 text-luna-danger`}>Chờ đối soát</span>
}

function ConfirmReconcileDialog({
  count,
  total,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  count: number
  total: number
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reconcile-title"
        aria-describedby="reconcile-note"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-luna-primary/15 bg-luna-surface p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <span className="grid size-12 place-items-center rounded-full bg-luna-primary/10 text-luna-primary">
          <Icon name="price_check" className="text-2xl" />
        </span>
        <h2 id="reconcile-title" className="mt-4 text-xl font-bold text-luna-text">
          Xác nhận đã nhận tiền
        </h2>
        <p className="mt-3 flex items-baseline justify-between gap-3 rounded-lg border border-white/5 bg-luna-bg/70 px-4 py-3">
          <span className="text-luna-body">{formatCount(count)} đơn COD</span>
          <Money value={total} className="text-lg font-bold text-luna-primary" unitClassName="text-xs" />
        </p>
        <p id="reconcile-note" className="mt-4 text-sm leading-6 text-luna-body">
          Các đơn sẽ chuyển sang "Đã đối soát" và được tính là đủ điều kiện "Đã đối soát tiền thu hộ" khi xét giải ngân cho người bán.
        </p>
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-1.5 text-sm text-luna-danger">
            <Icon name="error" className="mt-0.5 text-base" />
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-10 rounded-lg border border-luna-line bg-luna-card px-5 text-sm font-semibold text-luna-text transition hover:border-luna-primary/50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button type="button" autoFocus onClick={onConfirm} disabled={busy} className="nx-gold min-h-10 px-5 disabled:opacity-60">
            {busy ? 'Đang xác nhận…' : 'Xác nhận'}
          </button>
        </div>
      </div>
    </div>
  )
}
