import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Pagination } from '../../components/common/Pagination'
import { Notice } from '../../components/admin/staffAdminUi'
import { adminCard } from '../../components/admin/staffAdminConfig'
import { WebhookDrawer } from '../../components/admin/WebhookDrawer'
import { RESULT_META, SOURCE_META, formatClock, formatDate, todayVn } from '../../components/admin/webhookConfig'
import { getErrorMessage } from '../../services/apiError'
import { USE_MOCK } from '../../services/config'
import { webhookService } from '../../services/webhookService'
import type { WebhookEvent, WebhookList, WebhookResult, WebhookSource, WebhookSummary } from '../../types/webhook'
import { formatCount, formatRate } from '../../utils/format'

const SIZES = [10, 25, 50]
const isSource = (v: string | null): v is WebhookSource => v === 'VNPAY' || v === 'GHN'
const isResult = (v: string | null): v is WebhookResult => v === 'SUCCESS' || v === 'DUPLICATE' || v === 'FAILED' || v === 'REJECTED'

function Kpi({ label, icon, value, badge, foot, tone }: { label: string; icon: string; value: string | undefined; badge?: string; foot: [string, string]; tone?: 'coral' }) {
  return (
    <div className={`${adminCard} flex flex-col gap-4 p-5 ${tone === 'coral' ? 'border-luna-danger/30 bg-gradient-to-b from-luna-danger-fill/30 to-luna-surface' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-xs font-semibold uppercase tracking-[0.1em] ${tone === 'coral' ? 'text-luna-danger' : 'text-luna-body'}`}>{label}</p>
        <Icon name={icon} className={`text-xl ${tone === 'coral' ? 'text-luna-danger' : 'text-luna-body'}`} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {value === undefined ? (
          <span className="h-9 w-24 animate-pulse rounded-md bg-white/5" />
        ) : (
          <p className={`text-[2rem] font-bold leading-none tabular-nums ${tone === 'coral' ? 'text-luna-danger' : 'text-luna-text'}`}>{value}</p>
        )}
        {badge && <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${tone === 'coral' ? 'bg-luna-danger-fill text-luna-danger' : 'bg-luna-primary/10 text-luna-primary'}`}>{badge}</span>}
      </div>
      <p className="flex justify-between gap-3 text-xs text-luna-body">
        <span>{foot[0]}</span>
        <span className="font-mono text-luna-text">{foot[1]}</span>
      </p>
    </div>
  )
}

function csvCell(v: unknown) {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function downloadCsv(rows: WebhookEvent[], day: string) {
  const header = ['Thời điểm', 'Nguồn', 'Sự kiện', 'Mô tả', 'Mã tham chiếu', 'Chữ ký hợp lệ', 'Kết quả', 'HTTP', 'Số lần thử', 'Khoá idempotency']
  const lines = rows.map((e) =>
    [formatClock(e.received_at, true), SOURCE_META[e.source].label, e.event_type, e.description, e.reference, e.signature_valid ? 'Có' : 'Không', RESULT_META[e.result].label, e.response_code ?? e.http_status ?? '', e.max_attempts ? `${e.attempts}/${e.max_attempts}` : String(e.attempts), e.idempotency_key]
      .map(csvCell)
      .join(','),
  )
  // BOM để Excel đọc đúng tiếng Việt
  const blob = new Blob(['﻿' + [header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `webhook-${day || 'tat-ca'}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/** Nhật ký webhook / IPN từ VNPAY và GHN: theo dõi, đối soát chữ ký, phát lại sự kiện lỗi. */
export function AdminWebhooksPage() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('q') ?? ''
  const sourceParam = params.get('source')
  const source = isSource(sourceParam) ? sourceParam : undefined
  const resultParam = params.get('result')
  const result = isResult(resultParam) ? resultParam : undefined
  const date = params.get('date') ?? todayVn()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const size = SIZES.includes(Number(params.get('size'))) ? Number(params.get('size')) : 25

  const [draft, setDraft] = useState(keyword)
  const [summary, setSummary] = useState<WebhookSummary | null>(null)
  const [data, setData] = useState<WebhookList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([webhookService.getWebhookSummary(), webhookService.listWebhookEvents({ keyword: keyword || undefined, source, result, date: date || undefined, page, size })])
      .then(([s, list]) => {
        if (!active) return
        setSummary(s)
        setData(list)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [keyword, source, result, date, page, size, tick])

  function update(next: Record<string, string | undefined>, keepPage = false) {
    const sp = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    if (!keepPage) sp.delete('page')
    setParams(sp)
  }

  function search(e: FormEvent) {
    e.preventDefault()
    update({ q: draft.trim() || undefined })
  }

  async function replay(event: WebhookEvent) {
    setBusy(true)
    setActionError(null)
    try {
      const res = await webhookService.replayWebhookEvent(event.event_id)
      setNotice(`Đã phát lại ${res.event_type} (${res.reference}): ${RESULT_META[res.result].label.toLowerCase()}.`)
      setTick((t) => t + 1)
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function exportCsv() {
    setExporting(true)
    try {
      const all = await webhookService.listWebhookEvents({ keyword: keyword || undefined, source, result, date: date || undefined, page: 1, size: 1000 })
      downloadCsv(all.data, date)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setExporting(false)
    }
  }

  const open = data?.data.find((e) => e.event_id === openId) ?? null
  const counts = data?.counts
  const pg = data?.pagination
  const chips: { label: string; count?: number; active: boolean; next: Record<string, string | undefined>; danger?: boolean }[] = [
    { label: 'Tất cả', count: counts?.all, active: !source && !result, next: { source: undefined, result: undefined } },
    { label: 'Lỗi / cần phát lại', count: counts?.failed, active: result === 'FAILED', next: { result: 'FAILED', source: undefined }, danger: true },
    { label: 'VNPAY IPN', count: counts?.vnpay, active: source === 'VNPAY' && !result, next: { source: 'VNPAY', result: undefined } },
    { label: 'GHN Vận chuyển', count: counts?.ghn, active: source === 'GHN' && !result, next: { source: 'GHN', result: undefined } },
  ]
  const selectCls = 'h-11 rounded-lg border border-white/10 bg-luna-bg px-3 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none [color-scheme:dark]'

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm text-luna-muted">
            <Icon name="integration_instructions" className="text-base" /> Hạ tầng tích hợp
            <Icon name="chevron_right" className="text-base" /> <span className="font-semibold text-luna-text">Nhật ký webhook & IPN</span>
            {USE_MOCK && <span className="nx-tag nx-tag-rust ml-2">Dữ liệu mẫu</span>}
          </p>
          <h1 className="bm-ui-title mt-2 flex flex-wrap items-center gap-3 text-[2rem] text-luna-text sm:text-[2.5rem]">
            Nhật ký webhook & IPN
            <span className="rounded-md border border-luna-primary/30 bg-luna-primary/10 px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-[0.1em] text-luna-primary">Audit trail</span>
          </h1>
          <p className="mt-1 max-w-3xl text-base text-luna-body">
            Giám sát và đối soát chữ ký (HMAC-SHA512) của các gói tin từ <b className="text-luna-text">GHN</b> và cổng thanh toán <b className="text-luna-text">VNPAY IPN</b>; phát
            lại sự kiện xử lý lỗi.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void exportCsv()}
            disabled={exporting || !data}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text hover:border-luna-primary/40 hover:text-luna-primary disabled:opacity-50"
          >
            <Icon name="download" className="text-lg" />
            {exporting ? 'Đang xuất…' : 'Xuất CSV'}
          </button>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="nx-gold inline-flex min-h-11 items-center gap-2 px-4">
            <Icon name="sync" className="text-lg" />
            Đồng bộ mới
          </button>
        </div>
      </header>

      <section aria-label="Chỉ số 24 giờ" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Tổng sự kiện (24h)"
          icon="hub"
          value={summary ? formatCount(summary.total_24h) : undefined}
          badge={summary ? `${summary.change_rate >= 0 ? '+' : ''}${formatRate(summary.change_rate)}` : undefined}
          foot={['Đỉnh lưu lượng', summary ? `${summary.peak_per_minute} sự kiện/phút · ${formatClock(summary.peak_at).slice(0, 5)}` : '—']}
        />
        <Kpi
          label="Xác thực chữ ký"
          icon="verified_user"
          value={summary ? formatRate(summary.verified_rate) : undefined}
          badge={summary ? `${formatCount(summary.verified_count)} hợp lệ` : undefined}
          foot={['Sai chữ ký', summary ? formatCount(summary.signature_mismatch) : '—']}
        />
        <Kpi
          label="Sự kiện lỗi / cần xử lý"
          icon="error"
          tone="coral"
          value={summary ? formatCount(summary.failed) : undefined}
          badge={summary?.failed ? 'Cần phát lại' : undefined}
          foot={['Theo nguồn', summary ? `${summary.failed_by_source.VNPAY} VNPAY · ${summary.failed_by_source.GHN} GHN` : '—']}
        />
        <Kpi label="Chặn trùng lặp" icon="fingerprint" value={summary ? formatCount(summary.deduped) : undefined} badge="An toàn" foot={['Không cộng tiền hai lần', 'Idempotency key']} />
      </section>

      <Notice message={notice} onClose={() => setNotice(null)} />
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được nhật ký. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Bộ lọc" className={`${adminCard} flex flex-col gap-4 p-4`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form role="search" onSubmit={search} className="relative flex-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
            <input
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={100}
              aria-label="Tìm theo mã đơn hàng hoặc mã giao dịch"
              placeholder="Mã đơn hàng / mã giao dịch / mã vận đơn…"
              className="h-11 w-full rounded-lg border border-white/10 bg-luna-bg pl-10 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
            />
          </form>
          <select aria-label="Nguồn" value={source ?? ''} onChange={(e) => update({ source: e.target.value || undefined })} className={selectCls}>
            <option value="">Nguồn: tất cả</option>
            <option value="VNPAY">VNPAY IPN</option>
            <option value="GHN">GHN Vận chuyển</option>
          </select>
          <select aria-label="Kết quả" value={result ?? ''} onChange={(e) => update({ result: e.target.value || undefined })} className={selectCls}>
            <option value="">Kết quả: tất cả</option>
            {(Object.keys(RESULT_META) as WebhookResult[]).map((r) => (
              <option key={r} value={r}>
                {RESULT_META[r].label}
              </option>
            ))}
          </select>
          <input type="date" aria-label="Ngày (giờ Việt Nam)" value={date} onChange={(e) => update({ date: e.target.value || '' })} className={selectCls} />
          <button
            type="button"
            onClick={() => {
              setDraft('')
              setParams({})
            }}
            aria-label="Xoá bộ lọc"
            title="Xoá bộ lọc"
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-white/10 bg-luna-card text-luna-body hover:text-luna-primary"
          >
            <Icon name="restart_alt" className="text-xl" />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <button
                key={c.label}
                type="button"
                aria-pressed={c.active}
                onClick={() => update(c.next)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition ${
                  c.active
                    ? c.danger
                      ? 'border-luna-danger/60 bg-luna-danger-fill/70 text-luna-danger'
                      : 'border-luna-primary bg-luna-primary text-luna-on-primary'
                    : c.danger
                      ? 'border-luna-danger/40 text-luna-danger hover:bg-luna-danger-fill/40'
                      : 'border-white/10 bg-luna-card text-luna-text hover:text-luna-text'
                }`}
              >
                {c.danger && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
                {c.label} ({c.count ?? '…'})
              </button>
            ))}
          </div>
          {pg && (
            <p className="font-mono text-xs text-luna-muted">
              Đang hiển thị {pg.total_items ? (pg.page - 1) * pg.size + 1 : 0} – {Math.min(pg.page * pg.size, pg.total_items)} trên {formatCount(pg.total_items)} sự kiện
            </p>
          )}
        </div>
      </section>

      <section aria-label="Danh sách sự kiện" className={`${adminCard} overflow-hidden`}>
        {!data && !error && (
          <div className="flex flex-col gap-3 p-5">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-white/[0.03]" />
            ))}
          </div>
        )}
        {data && data.data.length === 0 && (
          <p className="flex flex-col items-center gap-2 py-16 text-center text-sm text-luna-muted">
            <Icon name="inbox" className="text-3xl text-luna-muted" />
            Không có sự kiện nào khớp bộ lọc.
          </p>
        )}
        {data && data.data.length > 0 && (
          <ul className="flex flex-col md:hidden">
            {data.data.map((e) => {
              const failed = e.result === 'FAILED'
              return (
                <li key={e.event_id} className={`flex flex-col gap-2 border-b border-white/5 p-4 last:border-b-0 ${failed ? 'bg-luna-danger-fill/10' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${SOURCE_META[e.source].chip}`}>
                      <Icon name={SOURCE_META[e.source].icon} className="text-sm!" />
                      {SOURCE_META[e.source].label}
                    </span>
                    <span className="font-mono text-xs text-luna-muted">{formatClock(e.received_at, true)}</span>
                  </div>
                  <p className="break-all font-mono text-sm font-semibold text-luna-text">{e.event_type}</p>
                  <p className="text-xs text-luna-muted">
                    {e.description} · <span className="font-mono text-luna-body">{e.reference}</span>
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${RESULT_META[e.result].pill}`}>
                      {e.signature_valid ? '' : 'Sai chữ ký · '}
                      {e.result_note}
                    </span>
                    <span className="flex gap-2">
                      {failed && (
                        <button type="button" disabled={busy} onClick={() => { setOpenId(e.event_id); void replay(e) }} className="nx-gold inline-flex min-h-9 items-center px-3 text-xs">
                          Phát lại
                        </button>
                      )}
                      <button type="button" onClick={() => { setActionError(null); setOpenId(e.event_id) }} className="inline-flex min-h-9 items-center rounded-lg border border-white/10 bg-luna-card px-3 text-xs font-semibold text-luna-text">
                        Chi tiết
                      </button>
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {data && data.data.length > 0 && (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[1080px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/5 bg-luna-bg/60 text-xs font-semibold uppercase tracking-[0.08em] text-luna-body">
                  <th scope="col" className="py-4 pl-5 pr-3">Thời điểm (GMT+7)</th>
                  <th scope="col" className="px-3 py-4">Nguồn</th>
                  <th scope="col" className="px-3 py-4">Sự kiện</th>
                  <th scope="col" className="px-3 py-4">Mã tham chiếu</th>
                  <th scope="col" className="px-3 py-4">Chữ ký</th>
                  <th scope="col" className="px-3 py-4">Kết quả xử lý</th>
                  <th scope="col" className="px-3 py-4 text-center">Thử lại</th>
                  <th scope="col" className="py-4 pl-3 pr-5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((e) => {
                  const r = RESULT_META[e.result]
                  const s = SOURCE_META[e.source]
                  const failed = e.result === 'FAILED'
                  return (
                    <tr key={e.event_id} className={`border-b border-white/5 last:border-b-0 ${failed ? 'bg-luna-danger-fill/10 shadow-[inset_3px_0_0_rgb(255_108_108/0.7)]' : ''} ${openId === e.event_id ? 'bg-luna-primary/5' : ''}`}>
                      <td className="py-4 pl-5 pr-3 font-mono text-sm">
                        <p className="font-semibold text-luna-text">{formatClock(e.received_at)}</p>
                        <p className="text-xs text-luna-muted">{formatDate(e.received_at)}</p>
                      </td>
                      <td className="px-3 py-4">
                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-xs font-semibold ${s.chip}`}>
                          <Icon name={s.icon} className="text-sm!" />
                          {s.label}
                        </span>
                      </td>
                      <td className="max-w-64 px-3 py-4">
                        <p className="font-mono text-sm font-semibold text-luna-text">{e.event_type}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-luna-muted">{e.description}</p>
                      </td>
                      <td className="px-3 py-4">
                        <span className="whitespace-nowrap rounded bg-luna-bg px-1.5 py-0.5 font-mono text-xs text-luna-text">{e.reference}</span>
                      </td>
                      <td className="px-3 py-4">
                        <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${e.signature_valid ? 'text-luna-primary' : 'text-luna-danger'}`}>
                          <Icon name={e.signature_valid ? 'verified' : 'gpp_bad'} className="text-base" />
                          {e.signature_valid ? 'Hợp lệ' : 'Sai chữ ký'}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${r.pill}`}>
                          <span aria-hidden className="size-1.5 rounded-full bg-current" />
                          {e.result_note}
                        </span>
                      </td>
                      <td className="px-3 py-4 text-center font-mono text-xs">
                        {e.result === 'DUPLICATE' ? (
                          <span className="text-luna-muted">—</span>
                        ) : (
                          <>
                            <p className={failed ? 'font-bold text-luna-danger' : 'text-luna-body'}>
                              {e.attempts}{e.max_attempts ? `/${e.max_attempts}` : ' lần'}
                            </p>
                            {failed && !!e.max_attempts && e.attempts >= e.max_attempts && <p className="text-[10px] text-luna-muted">Hết lượt tự động</p>}
                          </>
                        )}
                      </td>
                      <td className="py-4 pl-3 pr-5">
                        <div className="flex items-center justify-end gap-2">
                          {failed && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setOpenId(e.event_id)
                                void replay(e)
                              }}
                              className="nx-gold inline-flex min-h-9 items-center whitespace-nowrap px-3 text-xs disabled:opacity-50"
                            >
                              Phát lại
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null)
                              setOpenId(e.event_id)
                            }}
                            className="inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-white/10 bg-luna-card px-3 text-xs font-semibold text-luna-text hover:border-luna-primary/40 hover:text-luna-primary"
                          >
                            Chi tiết
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {pg && pg.total_items > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 px-5 py-4">
            <label className="flex items-center gap-2 text-sm text-luna-body">
              Kích thước trang:
              <select value={size} onChange={(e) => update({ size: e.target.value })} className="h-9 rounded-lg border border-white/10 bg-luna-bg px-2 text-sm text-luna-text [color-scheme:dark]">
                {SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n} sự kiện
                  </option>
                ))}
              </select>
            </label>
            <Pagination page={pg.page} totalPages={pg.total_pages} onChange={(p) => update({ page: String(p) }, true)} />
          </div>
        )}
      </section>

      {open && (
        <WebhookDrawer
          event={open}
          busy={busy}
          error={actionError}
          onClose={() => {
            setOpenId(null)
            setActionError(null)
          }}
          onReplay={() => void replay(open)}
        />
      )}
    </div>
  )
}
