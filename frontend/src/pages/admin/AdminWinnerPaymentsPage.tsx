import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Pagination } from '../../components/common/Pagination'
import { adminCard } from '../../components/admin/staffAdminConfig'
import { formatClock } from '../../components/admin/webhookConfig'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { USE_MOCK } from '../../services/config'
import { winnerMonitorService } from '../../services/winnerMonitorService'
import type { MonitorStatus, WinnerDetail, WinnerMonitorList, WinnerRow } from '../../types/winnerMonitor'
import { pad2 } from '../../utils/format'

const vnd = new Intl.NumberFormat('vi-VN')
const money = (n: number) => `${vnd.format(n)} đ`
const compact = (n: number) => (n >= 1e9 ? `${(n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ` : `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} triệu`)

const STATUS: Record<MonitorStatus, { label: string; pill: string }> = {
  AWAITING_PAYMENT: { label: 'Đang chờ thanh toán', pill: 'border-luna-primary/40 bg-luna-primary/5 text-luna-primary' },
  PAID: { label: 'Đã thanh toán', pill: 'border-luna-success/40 bg-luna-success/10 text-luna-success' },
  TRANSACTION_NOT_COMPLETED: { label: 'Quá hạn · mất cọc', pill: 'border-luna-danger/50 bg-luna-danger-fill/70 text-luna-danger' },
  FLAGGED: { label: 'Tài chính gắn cờ', pill: 'border-luna-warning/50 bg-luna-warning/10 text-luna-warning' },
}
const TABS: { id?: MonitorStatus; label: string }[] = [
  { label: 'Tất cả' },
  { id: 'AWAITING_PAYMENT', label: 'Đang chờ thu' },
  { id: 'FLAGGED', label: 'Tài chính gắn cờ' },
  { id: 'TRANSACTION_NOT_COMPLETED', label: 'Quá hạn vi phạm' },
  { id: 'PAID', label: 'Đã thanh toán' },
]
const isStatus = (v: string | null): v is MonitorStatus => v === 'AWAITING_PAYMENT' || v === 'PAID' || v === 'TRANSACTION_NOT_COMPLETED' || v === 'FLAGGED'

/** "còn 5 giờ 12 phút" / "quá hạn" theo hạn 24 giờ */
function Countdown({ row, now }: { row: WinnerRow; now: number }) {
  if (row.status === 'PAID') return <span className="text-luna-success">Đã trả {row.paid_at ? formatClock(row.paid_at) : ''}</span>
  if (row.status === 'FLAGGED') return <span className="text-luna-warning">Tạm dừng hạn phạt</span>
  if (!row.payment_due_at) return <span className="text-luna-warning">Chờ người bán bổ sung, chưa tính giờ</span>
  const left = Date.parse(row.payment_due_at) - now
  if (row.status === 'TRANSACTION_NOT_COMPLETED' || left <= 0) return <span className="text-luna-danger">Quá hạn</span>
  const h = Math.floor(left / 3_600_000)
  const m = Math.floor((left % 3_600_000) / 60_000)
  return <span className={h < 3 ? 'font-bold text-luna-danger' : 'text-luna-text'}>còn {h} giờ {pad2(m)} phút</span>
}

function Kpi({ label, icon, value, unit, foot, tone }: { label: string; icon: string; value: string | undefined; unit: string; foot: [string, string]; tone: 'cyan' | 'green' | 'coral' | 'orange' }) {
  const color = { cyan: 'text-luna-primary', green: 'text-luna-success', coral: 'text-luna-danger', orange: 'text-luna-warning' }[tone]
  return (
    <div className={`${adminCard} flex flex-col gap-3 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-luna-body">{label}</p>
        <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-lg bg-luna-card ${color}`}>
          <Icon name={icon} className="text-xl" />
        </span>
      </div>
      <p className="flex items-baseline gap-2">
        {value === undefined ? <span className="h-9 w-14 animate-pulse rounded bg-white/5" /> : <span className={`text-[2.25rem] font-bold leading-none tabular-nums ${color}`}>{value}</span>}
        <span className="font-mono text-xs text-luna-muted">{unit}</span>
      </p>
      <p className="flex justify-between gap-3 border-t border-white/5 pt-3 text-xs text-luna-body">
        <span>{foot[0]}</span>
        <span className="text-right font-mono font-semibold text-luna-text">{foot[1]}</span>
      </p>
    </div>
  )
}

function exportDossier(d: WinnerDetail) {
  const lines = [
    `HỒ SƠ THANH TOÁN NGƯỜI THẮNG — ${d.product_name}`,
    `Người thắng: ${d.winner_display}${d.winner_tier ? ` (${d.winner_tier})` : ''}`,
    `Giá chốt: ${money(d.hammer_price)} · Cọc: ${money(d.deposit)} · Còn phải nộp: ${money(d.remaining_amount)}`,
    `Chốt phiên: ${formatClock(d.closed_at, true)} · Hạn thanh toán: ${d.payment_due_at ? `${formatClock(d.payment_due_at, true)} (GMT+7)` : 'chưa tính giờ (chờ người bán bổ sung)'}`,
    `Trạng thái: ${STATUS[d.status].label}`,
    d.flag ? `Cờ Tài chính: ${d.flag.raised_by} lúc ${formatClock(d.flag.raised_at, true)} — ${d.flag.note}` : '',
    '',
    'DÒNG THỜI GIAN',
    ...d.timeline.map((e) => `${formatClock(e.at, true)}  [${e.label}] ${e.description}`),
    '',
    `Trích xuất lúc ${formatClock(new Date().toISOString(), true)} GMT+7`,
  ].filter((l, i, arr) => l !== '' || arr[i - 1] !== '')
  const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ho-so-thanh-toan-${d.auction_id}.txt`
  a.click()
  URL.revokeObjectURL(url)
}

const TONE_DOT = { ok: 'bg-luna-primary text-luna-on-primary', info: 'bg-luna-primary text-luna-on-primary', warn: 'bg-luna-warning text-luna-on-primary', bad: 'bg-luna-danger text-luna-on-primary' }
const TONE_ICON = { ok: 'check', info: 'visibility', warn: 'schedule', bad: 'priority_high' }

function DetailDrawer({ auctionId, now, onClose }: { auctionId: string; now: number; onClose: () => void }) {
  const [d, setD] = useState<WinnerDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    winnerMonitorService
      .getWinnerPayment(auctionId)
      .then((x) => active && setD(x))
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [auctionId])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#010a11]/60 backdrop-blur-[2px]" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-labelledby="wp-title" onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-[540px] flex-col border-l border-white/10 bg-luna-surface">
        <header className="flex items-start justify-between gap-3 border-b border-white/5 p-5">
          <div>
            <h2 id="wp-title" className="text-lg font-bold text-luna-primary">Thanh tra tiến độ thanh toán</h2>
            {d && <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS[d.status].pill}`}>{STATUS[d.status].label}</span>}
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid size-9 place-items-center rounded-lg text-luna-body hover:bg-white/5 hover:text-luna-text">
            <Icon name="close" className="text-xl" />
          </button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {error && <p className="text-sm text-luna-danger">{error}</p>}
          {!d && !error && <div className="h-72 animate-pulse rounded-xl bg-white/[0.03]" />}
          {d && (
            <>
              <section className="flex gap-4 rounded-xl border border-white/5 bg-luna-bg p-4">
                {d.image_url && <img src={d.image_url} alt="" className="size-20 shrink-0 rounded-lg object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-luna-text">{d.product_name}</p>
                  <p className="mt-0.5 text-xs text-luna-muted">
                    Người thắng: <b className="text-luna-text">{d.winner_display}</b>
                    {d.winner_tier && ` · ${d.winner_tier}`}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-luna-muted">Giá chốt búa</dt>
                      <dd className="font-mono font-semibold text-luna-text">{money(d.hammer_price)}</dd>
                    </div>
                    <div className="text-right">
                      <dt className="text-luna-muted">{d.status === 'PAID' ? 'Đã nộp' : 'Còn lại phải nộp'}</dt>
                      <dd className="font-mono text-base font-bold text-luna-primary">{money(d.remaining_amount)}</dd>
                    </div>
                  </dl>
                </div>
              </section>
              <dl className="grid grid-cols-3 gap-2 text-center text-xs">
                {[
                  ['Chốt phiên', formatClock(d.closed_at, true)],
                  ['Hạn thanh toán', d.payment_due_at ? formatClock(d.payment_due_at, true) : 'Chờ người bán bổ sung'],
                  ['Cọc cấn trừ', money(d.deposit)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-luna-bg px-2 py-2.5">
                    <dt className="text-luna-muted">{k}</dt>
                    <dd className="mt-1 font-mono font-semibold text-luna-text">{v}</dd>
                  </div>
                ))}
              </dl>
              {d.flag && (
                <section className="rounded-xl border border-luna-warning/40 bg-luna-warning/[0.06] p-4">
                  <p className="flex items-center justify-between gap-2 text-sm font-bold text-luna-warning">
                    <span className="flex items-center gap-2">
                      <Icon name="flag" className="text-lg" /> Nghi lỗi cổng thanh toán
                    </span>
                    <span className="rounded bg-luna-warning px-1.5 py-0.5 text-[10px] font-bold uppercase text-luna-on-primary">Đang bật</span>
                  </p>
                  <p className="mt-1 text-xs text-luna-body">
                    Gắn bởi <b className="text-luna-warning">{d.flag.raised_by}</b> lúc {formatClock(d.flag.raised_at, true)}
                  </p>
                  <p className="mt-2 rounded-lg bg-luna-bg p-3 text-xs leading-5 text-luna-text">{d.flag.note}</p>
                </section>
              )}
              <section>
                <h3 className="flex items-center justify-between gap-2 text-sm font-bold text-luna-text">
                  <span className="flex items-center gap-2">
                    <Icon name="timeline" className="text-lg text-luna-primary" /> Tiến độ thanh toán (24 giờ)
                  </span>
                  <span className="text-xs font-normal text-luna-muted">
                    <Countdown row={d} now={now} />
                  </span>
                </h3>
                <ol className="mt-4 space-y-3 border-l border-white/10 pl-5">
                  {d.timeline.map((e) => (
                    <li key={e.at + e.label} className="relative">
                      <span aria-hidden className={`absolute -left-[29px] top-3 grid size-4 place-items-center rounded-full ${TONE_DOT[e.tone]}`}>
                        <Icon name={TONE_ICON[e.tone]} className="text-[11px]!" />
                      </span>
                      <div className="rounded-lg border border-white/5 bg-luna-bg p-3">
                        <p className="flex items-center justify-between gap-2 font-mono text-xs">
                          <span className="text-luna-text">{formatClock(e.at, true)}</span>
                          <span className={`rounded px-1.5 py-0.5 font-sans text-[11px] font-semibold ${e.tone === 'bad' ? 'bg-luna-danger-fill text-luna-danger' : e.tone === 'warn' ? 'bg-luna-warning/15 text-luna-warning' : 'bg-white/5 text-luna-body'}`}>
                            {e.label}
                          </span>
                        </p>
                        <p className="mt-1.5 text-sm leading-6 text-luna-body">{e.description}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </div>
        <footer className="flex items-center justify-between gap-3 border-t border-white/5 p-5">
          <p className="text-xs text-luna-muted">Chế độ chỉ xem · không can thiệp trạng thái thanh toán</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="min-h-10 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text">
              Đóng
            </button>
            <button type="button" disabled={!d} onClick={() => d && exportDossier(d)} className="nx-gold inline-flex min-h-10 items-center gap-2 whitespace-nowrap px-3 disabled:opacity-50">
              <Icon name="download" className="text-lg" />
              Trích xuất hồ sơ
            </button>
          </div>
        </footer>
      </aside>
    </div>
  )
}

/** Theo dõi người thắng thanh toán trong hạn 24 giờ (chỉ xem): đang chờ, đã trả, quá hạn mất cọc, Tài chính gắn cờ. */
export function AdminWinnerPaymentsPage() {
  const [params, setParams] = useSearchParams()
  const statusParam = params.get('status')
  const status = isStatus(statusParam) ? statusParam : undefined
  const keyword = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [data, setData] = useState<WinnerMonitorList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [syncedAt, setSyncedAt] = useState<number | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const now = useNow(30_000)

  useEffect(() => {
    let active = true
    winnerMonitorService
      .listWinnerPayments({ status, keyword: keyword || undefined, page, size: 5 })
      .then((d) => {
        if (!active) return
        setData(d)
        setError(null)
        setSyncedAt(Date.now())
      })
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [status, keyword, page, tick])

  // Làm mới mỗi 60 giây để bộ đếm và trạng thái không lệch
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000)
    return () => window.clearInterval(id)
  }, [])

  function update(key: string, value: string | undefined) {
    const sp = new URLSearchParams(params)
    if (value) sp.set(key, value)
    else sp.delete(key)
    if (key !== 'page') sp.delete('page')
    setParams(sp)
  }

  const s = data?.summary
  const pg = data?.pagination

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="flex flex-wrap gap-2 font-mono text-[11px] uppercase tracking-[0.1em]">
            <span className="rounded border border-white/10 bg-luna-card px-2 py-0.5 text-luna-body">Chế độ giám sát chỉ xem</span>
            <span className="rounded border border-luna-danger/30 bg-luna-danger-fill/40 px-2 py-0.5 text-luna-danger">Không tự động đăng lại lô</span>
            {USE_MOCK && <span className="nx-tag nx-tag-rust">Dữ liệu mẫu</span>}
          </p>
          <h1 className="bm-ui-title mt-2 text-[2rem] text-luna-text sm:text-[2.5rem]">Theo dõi người thắng thanh toán</h1>
          <p className="mt-1 max-w-3xl text-base text-luna-body">
            Giám sát tiến độ thanh toán của người thắng đấu giá trong hạn 24 giờ. Quá hạn, hệ thống tự tịch thu tiền cọc và ghi nhận vi phạm; lô không tự động đăng lại.
          </p>
        </div>
        <button type="button" onClick={() => setTick((t) => t + 1)} className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text hover:text-luna-primary">
          <Icon name="sync" className="text-lg" />
          Đồng bộ
        </button>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Tổng quan" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Đang chờ thanh toán (24h)" icon="hourglass_top" tone="cyan" value={s && pad2(s.awaiting)} unit="phiên đếm ngược" foot={['Giá trị chờ thu', s ? compact(s.awaiting_amount) : '—']} />
        <Kpi label="Đã thanh toán hôm nay" icon="task_alt" tone="green" value={s && pad2(s.paid_today)} unit="phiên" foot={['Bước tiếp theo', 'Chuyển kho bàn giao']} />
        <Kpi label="Quá hạn · mất cọc" icon="block" tone="coral" value={s && pad2(s.not_completed)} unit="phiên" foot={['Cọc đã tịch thu', s ? compact(s.forfeited_amount) : '—']} />
        <Kpi label="Tài chính gắn cờ" icon="flag" tone="orange" value={s && pad2(s.flagged)} unit="phiên tạm dừng hạn phạt" foot={['Lý do', 'Đối soát VNPAY IPN']} />
      </section>

      <section className={`${adminCard} overflow-hidden`}>
        <div className="flex flex-col gap-3 border-b border-white/5 p-4">
          <div role="tablist" aria-label="Trạng thái" className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const active = t.id === status
              const n = data ? data.counts[t.id ?? 'all'] : null
              return (
                <button
                  key={t.label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => update('status', t.id)}
                  className={`min-h-9 rounded-lg px-3 text-sm font-semibold transition ${active ? 'bg-luna-primary text-luna-on-primary' : 'bg-luna-bg text-luna-body hover:text-luna-text'}`}
                >
                  {t.label} {n !== null && `(${pad2(n)})`}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-80">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
              <input
                type="search"
                defaultValue={keyword}
                onChange={(e) => update('q', e.target.value.trim() || undefined)}
                aria-label="Tìm theo tên lô hoặc người thắng"
                placeholder="Tìm theo tên lô, người thắng…"
                className="h-10 w-full rounded-lg border border-white/10 bg-luna-bg pl-10 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
              />
            </div>
            {syncedAt && (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-luna-muted">
                <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Đồng bộ lúc {formatClock(new Date(syncedAt).toISOString())}
              </span>
            )}
          </div>
        </div>

        {!data && !error && <div className="m-4 h-64 animate-pulse rounded-lg bg-white/[0.03]" />}
        {data && data.data.length === 0 && <p className="py-14 text-center text-sm text-luna-muted">Không có phiên nào khớp bộ lọc.</p>}
        {data && data.data.length > 0 && (
          <ul className="flex flex-col">
            {data.data.map((r) => {
              const bad = r.status === 'TRANSACTION_NOT_COMPLETED'
              return (
                <li key={r.auction_id} className="border-b border-white/5 last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setOpenId(r.auction_id)}
                    className={`grid w-full gap-3 px-4 py-4 text-left transition hover:bg-white/[0.02] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.3fr)] md:items-center ${
                      r.status === 'FLAGGED' ? 'shadow-[inset_3px_0_0_rgb(245_185_74/0.8)]' : bad ? 'bg-luna-danger-fill/10' : ''
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      {r.image_url ? <img src={r.image_url} alt="" className="size-11 shrink-0 rounded-lg object-cover" /> : <span className="size-11 shrink-0 rounded-lg bg-luna-card" />}
                      <span className={`line-clamp-2 text-sm font-semibold ${bad ? 'text-luna-muted line-through' : 'text-luna-text'}`}>{r.product_name}</span>
                    </span>
                    <span className="text-sm">
                      <span className={`flex items-center gap-1 font-semibold ${r.winner_penalized ? 'text-luna-danger' : 'text-luna-text'}`}>
                        <Icon name={r.winner_penalized ? 'gpp_bad' : 'verified_user'} className="text-sm!" />
                        {r.winner_display}
                      </span>
                      <span className="text-xs text-luna-muted">{r.winner_penalized ? 'Đã bị trừ uy tín' : (r.winner_tier ?? 'Thành viên')}</span>
                    </span>
                    <span className="font-mono text-sm md:text-right">
                      <span className="block text-luna-text">{money(r.hammer_price)}</span>
                      <span className="text-xs text-luna-muted">
                        Cọc {money(r.deposit)} {bad ? '· đã tịch thu' : r.status === 'PAID' ? '· đã cấn trừ' : '· đang khoá'}
                      </span>
                    </span>
                    <span className="font-mono text-sm md:text-right">
                      <span className={`block font-bold ${bad ? 'text-luna-danger' : 'text-luna-primary'}`}>{bad ? 'Huỷ giao dịch' : money(r.remaining_amount)}</span>
                      <span className="text-xs text-luna-muted">{r.status === 'PAID' ? 'đã nộp' : bad ? 'không hoàn tất' : 'còn phải nộp'}</span>
                    </span>
                    <span className="flex flex-col items-start gap-1 text-xs md:items-end">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 font-semibold ${STATUS[r.status].pill}`}>{STATUS[r.status].label}</span>
                      <Countdown row={r} now={now} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {pg && pg.total_items > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 px-4 py-3">
            <p className="font-mono text-xs text-luna-muted">
              Hiển thị {(pg.page - 1) * pg.size + 1} – {Math.min(pg.page * pg.size, pg.total_items)} của {pg.total_items} lô đấu giá
            </p>
            <Pagination page={pg.page} totalPages={pg.total_pages} onChange={(p) => update('page', String(p))} />
          </div>
        )}
      </section>

      <section className={`${adminCard} flex items-start gap-4 p-5`}>
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-luna-primary/10 text-luna-primary">
          <Icon name="gavel" className="text-2xl" />
        </span>
        <div>
          <h2 className="text-base font-bold text-luna-text">Quy chuẩn thanh toán người thắng</h2>
          <p className="mt-1 text-sm leading-6 text-luna-body">
            Hạn 24 giờ tính từ lúc chốt phiên. Hết hạn mà đơn chưa thanh toán đủ, tiền cọc bị tịch thu (DEPOSIT_FORFEIT) và giao dịch không hoàn tất, không cần lệnh thủ công. Khi Tài
            chính gắn cờ lỗi cổng thanh toán, hạn phạt tạm dừng cho tới khi đối soát xong.
          </p>
        </div>
      </section>

      {openId && <DetailDrawer auctionId={openId} now={now} onClose={() => setOpenId(null)} />}
    </div>
  )
}
