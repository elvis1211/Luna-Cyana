import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Notice } from '../../components/admin/staffAdminUi'
import { adminCard } from '../../components/admin/staffAdminConfig'
import { FeeTierDialog } from '../../components/admin/FeeTierDialog'
import { RejectReviewDialog } from '../../components/staff/common/RejectReviewDialog'
import { getErrorMessage } from '../../services/apiError'
import { feeScheduleService } from '../../services/feeScheduleService'
import type { FeeSchedule, FeeScheduleOverview, FeeScheduleStatus, FeeTier, FeeTierInput } from '../../types/feeSchedule'
import { ADMIN_PATHS } from '../../utils/adminPaths'
import { findGaps, sortTiers } from '../../utils/feeTiers'
import { formatViDate, timeAgo } from '../../components/admin/staffAdminConfig'

const vnd = new Intl.NumberFormat('vi-VN')
const pct = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const money = (n: number) => `${vnd.format(n)} đ`
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
const shortDate = (ymd: string) => ymd.split('-').reverse().join('/')

const STATUS: Record<FeeScheduleStatus, { label: string; cls: string }> = {
  DRAFT: { label: 'Bản thảo chưa chốt', cls: 'border-luna-danger/50 bg-luna-danger-fill/70 text-luna-danger' },
  PENDING_APPROVAL: { label: 'Chờ phê duyệt', cls: 'border-luna-warning/50 bg-luna-warning/10 text-luna-warning' },
  APPROVED: { label: 'Đang áp dụng', cls: 'border-luna-primary/40 bg-luna-primary/10 text-luna-primary' },
  REJECTED: { label: 'Từ chối', cls: 'border-luna-danger/40 bg-luna-danger-fill/50 text-luna-danger' },
}

const TABS = [
  { label: 'Phí dịch vụ ký gửi', sub: 'Consignment Fee Tiers', icon: 'account_balance', ready: true },
  { label: 'Phí bán trực tiếp', sub: 'Direct-Sale Fee', icon: 'storefront', ready: false },
  { label: 'Hoa hồng gõ búa', sub: 'Auction Commission', icon: 'gavel', ready: false },
]

type Pending = { kind: 'add' } | { kind: 'edit'; tier: FeeTier } | { kind: 'delete'; tier: FeeTier } | { kind: 'submit' } | null

function Kpi({ label, icon, children }: { label: string; icon: string; children: React.ReactNode }) {
  return (
    <div className={`${adminCard} flex flex-col gap-3 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-luna-body">{label}</p>
        <Icon name={icon} className="text-xl text-luna-primary" />
      </div>
      {children}
    </div>
  )
}

function DeleteDialog({ tier, busy, error, onCancel, onConfirm }: { tier: FeeTier; busy: boolean; error: string | null; onCancel: () => void; onConfirm: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="del-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-xl border border-luna-danger/30 bg-luna-surface p-6">
        <h2 id="del-title" className="text-xl font-bold text-luna-text">Xoá {tier.name}?</h2>
        <p className="mt-2 text-sm leading-6 text-luna-body">
          Dải {money(tier.min_value)} – {tier.max_value === null ? 'trở lên' : money(tier.max_value)} sẽ bị bỏ khỏi bản nháp. Nếu bậc nằm giữa, các bậc còn lại sẽ có khoảng hở cần lấp
          trước khi gửi duyệt.
        </p>
        {error && <p className="mt-3 text-sm text-luna-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-semibold text-luna-text disabled:opacity-50">
            Huỷ
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className="min-h-10 rounded-lg bg-luna-danger px-4 text-sm font-bold text-luna-on-primary hover:bg-luna-danger/90 disabled:opacity-60">
            {busy ? 'Đang xoá…' : 'Xoá bậc phí'}
          </button>
        </div>
      </div>
    </div>
  )
}

function TierTable({ tiers, status, readOnly, onEdit, onDelete }: { tiers: FeeTier[]; status: FeeScheduleStatus; readOnly: boolean; onEdit?: (t: FeeTier) => void; onDelete?: (t: FeeTier) => void }) {
  const pill = status === 'APPROVED' ? STATUS.APPROVED : status === 'PENDING_APPROVAL' ? STATUS.PENDING_APPROVAL : { label: 'Cần chốt', cls: STATUS.DRAFT.cls }
  return (
    <>
    <ul className="flex flex-col md:hidden">
      {tiers.map((t, i) => (
        <li key={t.tier_id} className="flex flex-col gap-2 border-b border-white/5 p-4 last:border-b-0">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-2 text-base font-semibold text-luna-text">
              <span className="grid size-7 place-items-center rounded-md bg-luna-card font-mono text-xs text-luna-primary">{String(i + 1).padStart(2, '0')}</span>
              {t.name}
            </p>
            <span className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${pill.cls}`}>{pill.label}</span>
          </div>
          <p className="font-mono text-xs text-luna-text">
            {money(t.min_value)} – {t.max_value === null ? 'trở lên' : money(t.max_value)}
          </p>
          <p className="flex flex-wrap gap-x-4 text-sm">
            <span className="text-luna-muted">Online <b className="text-luna-primary">{pct.format(t.online_rate)}%</b></span>
            <span className="text-luna-muted">Premium <b className="text-luna-warning">{pct.format(t.premium_rate)}%</b></span>
            <span className="text-luna-muted">VAT <b className="text-luna-text">{pct.format(t.vat_rate)}%</b></span>
          </p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-luna-muted">Hiệu lực từ {shortDate(t.effective_from)}</span>
            {!readOnly && (
              <span className="flex gap-1">
                <button type="button" onClick={() => onEdit?.(t)} aria-label={`Sửa ${t.name}`} className="grid size-9 place-items-center rounded-lg text-luna-body hover:text-luna-primary">
                  <Icon name="edit" className="text-lg" />
                </button>
                <button type="button" onClick={() => onDelete?.(t)} aria-label={`Xoá ${t.name}`} className="grid size-9 place-items-center rounded-lg text-luna-body hover:text-luna-danger">
                  <Icon name="delete" className="text-lg" />
                </button>
              </span>
            )}
          </div>
        </li>
      ))}
    </ul>
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[900px] border-collapse text-left">
        <thead>
          <tr className="border-b border-white/5 text-xs font-semibold uppercase tracking-[0.08em] text-luna-body">
            <th scope="col" className="py-3 pl-5 pr-3">Bậc phí</th>
            <th scope="col" className="px-3 py-3 text-right">Giá trị thẩm định (từ – đến)</th>
            <th scope="col" className="px-3 py-3 text-right">Phí Online</th>
            <th scope="col" className="px-3 py-3 text-right">Phí Premium</th>
            <th scope="col" className="px-3 py-3 text-center">VAT</th>
            <th scope="col" className="px-3 py-3 text-center">Hiệu lực từ</th>
            <th scope="col" className="px-3 py-3 text-center">Trạng thái</th>
            {!readOnly && <th scope="col" className="py-3 pl-3 pr-5 text-right">Thao tác</th>}
          </tr>
        </thead>
        <tbody>
          {tiers.map((t, i) => (
            <tr key={t.tier_id} className="border-b border-white/5 last:border-b-0">
              <td className="py-4 pl-5 pr-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-luna-card font-mono text-sm text-luna-primary">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <p className="text-base font-semibold text-luna-text">{t.name}</p>
                    {t.note && <p className="text-xs text-luna-muted">{t.note}</p>}
                  </div>
                </div>
              </td>
              <td className="px-3 py-4 text-right font-mono text-sm text-luna-text">
                <p className="whitespace-nowrap">{money(t.min_value)} –</p>
                <p className="whitespace-nowrap">{t.max_value === null ? 'trở lên' : money(t.max_value)}</p>
              </td>
              <td className="px-3 py-4 text-right text-xl font-bold text-luna-primary tabular-nums">{pct.format(t.online_rate)}%</td>
              <td className="px-3 py-4 text-right text-xl font-bold text-luna-warning tabular-nums">{pct.format(t.premium_rate)}%</td>
              <td className="px-3 py-4 text-center">
                <span className="rounded bg-luna-bg px-2 py-1 font-mono text-xs text-luna-text">{pct.format(t.vat_rate)}%</span>
              </td>
              <td className="px-3 py-4 text-center font-mono text-sm text-luna-body">{shortDate(t.effective_from)}</td>
              <td className="px-3 py-4 text-center">
                <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${pill.cls}`}>
                  <span aria-hidden className="size-1.5 rounded-full bg-current" />
                  {pill.label}
                </span>
              </td>
              {!readOnly && (
                <td className="py-4 pl-3 pr-5">
                  <div className="flex justify-end gap-1">
                    <button type="button" onClick={() => onEdit?.(t)} aria-label={`Sửa ${t.name}`} title="Sửa" className="grid size-9 place-items-center rounded-lg text-luna-body hover:bg-white/5 hover:text-luna-primary">
                      <Icon name="edit" className="text-lg" />
                    </button>
                    <button type="button" onClick={() => onDelete?.(t)} aria-label={`Xoá ${t.name}`} title="Xoá" className="grid size-9 place-items-center rounded-lg text-luna-body hover:bg-white/5 hover:text-luna-danger">
                      <Icon name="delete" className="text-lg" />
                    </button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  )
}

function HistoryItem({ item, now }: { item: FeeSchedule; now: number }) {
  const [open, setOpen] = useState(false)
  const s = STATUS[item.status]
  return (
    <li className="rounded-xl border border-white/5 bg-luna-bg p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-luna-card font-mono text-sm text-luna-text">{item.version}</span>
          <div>
            <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-luna-text">
              Phiên bản v{item.version}
              <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span>
              <span className="font-mono text-xs font-normal text-luna-muted">{item.decided_at ? formatViDate(item.decided_at) : timeAgo(item.updated_at, now)}</span>
            </p>
            <p className="mt-1 text-sm text-luna-body">
              {item.decided_by ? (
                <>
                  Người thẩm định: <b className="text-luna-text">{item.decided_by}</b>
                  {item.decision_note && <i className="text-luna-body"> — “{item.decision_note}”</i>}
                </>
              ) : (
                <>
                  Người tạo: <b className="text-luna-text">{item.created_by}</b>
                  {item.note && <i> — “{item.note}”</i>}
                </>
              )}
            </p>
          </div>
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-white/10 px-2 py-1 text-xs font-semibold text-luna-primary hover:bg-white/5">
          {item.tiers.length} bậc phí <Icon name={open ? 'expand_less' : 'expand_more'} className="text-sm!" />
        </button>
      </div>
      {open && (
        <div className="-mx-4 mt-3 border-t border-white/5">
          <TierTable tiers={item.tiers} status={item.status} readOnly />
        </div>
      )}
    </li>
  )
}

/** Cấu hình biểu phí dịch vụ ký gửi theo tier giá trị thẩm định; không có mức mặc định, mọi thay đổi phải được duyệt. */
export function AdminFeeTiersPage() {
  const [data, setData] = useState<FeeScheduleOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [pending, setPending] = useState<Pending>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [now] = useState(() => Date.now())

  useEffect(() => {
    let active = true
    feeScheduleService
      .getConsignmentFeeSchedule()
      .then((d) => {
        if (!active) return
        setData(d)
        setError(null)
      })
      .catch((c) => active && setError(getErrorMessage(c)))
    return () => {
      active = false
    }
  }, [tick])

  async function run(action: () => Promise<FeeScheduleOverview>, message: string) {
    setBusy(true)
    setActionError(null)
    try {
      setData(await action())
      setPending(null)
      setNotice(message)
    } catch (c) {
      setActionError(getErrorMessage(c))
    } finally {
      setBusy(false)
    }
  }

  const close = () => {
    setPending(null)
    setActionError(null)
  }

  const draft = data?.draft ?? null
  const tiers = draft ? sortTiers(draft.tiers) : []
  const editable = !draft || draft.status === 'DRAFT'
  const gaps = findGaps(tiers)
  const top = tiers[tiers.length - 1]
  const suggestedMin = top && top.max_value !== null ? top.max_value + 1 : tiers.length ? null : null
  const avg = (key: 'online_rate' | 'premium_rate') => (tiers.length ? tiers.reduce((s, t) => s + t[key], 0) / tiers.length : null)
  const onlineAvg = avg('online_rate')
  const premiumAvg = avg('premium_rate')
  const notFinal = !data?.active
  const openAdd = () => {
    setActionError(null)
    setPending({ kind: 'add' })
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-luna-muted">
            Quy định tài chính & biểu phí <span aria-hidden>›</span> <span className="text-luna-primary">Phí ký gửi</span>
          </p>
          <h1 className="bm-ui-title mt-2 text-[2rem] text-luna-text sm:text-[2.5rem]">Cấu hình biểu phí dịch vụ ký gửi</h1>
          <p className="mt-1 max-w-3xl text-base text-luna-body">
            Thiết lập các bậc phí áp dụng riêng cho dịch vụ thẩm định, lưu kho và hỗ trợ ký gửi hàng hoá đấu giá. Tách biệt hoàn toàn với{' '}
            <b className="text-luna-text">phí bán trực tiếp</b> và <b className="text-luna-text">hoa hồng gõ búa phiên đấu giá</b>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {draft && (
            <span className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 font-mono text-xs font-semibold uppercase ${STATUS[draft.status].cls}`}>
              <span aria-hidden className="size-2 rounded-full bg-current" />
              Trạng thái: {STATUS[draft.status].label}
            </span>
          )}
          <button type="button" disabled={!editable || !data} onClick={openAdd} className="nx-gold inline-flex min-h-11 items-center gap-2 px-4 disabled:opacity-50">
            <Icon name="add_circle" className="text-lg" />
            Thêm bậc phí
          </button>
        </div>
      </header>

      <div role="tablist" aria-label="Loại biểu phí" className={`${adminCard} grid gap-1 p-1.5 md:grid-cols-3`}>
        {TABS.map((t, i) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            aria-selected={i === 0}
            disabled={!t.ready}
            title={t.ready ? undefined : 'Chưa có cấu hình cho loại phí này'}
            className={`flex items-center justify-center gap-3 rounded-lg px-4 py-3 text-sm transition ${
              i === 0 ? 'bg-luna-card font-semibold text-luna-text' : 'cursor-not-allowed text-luna-muted'
            }`}
          >
            <Icon name={t.icon} className="text-xl" />
            <span className="text-left leading-tight">
              {t.label}
              <span className="block text-xs font-normal text-luna-muted">{t.sub}</span>
            </span>
            <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${i === 0 ? 'bg-luna-primary/15 text-luna-primary' : 'bg-white/5 text-luna-muted'}`}>
              {t.ready ? 'Đang chọn' : 'Chưa hỗ trợ'}
            </span>
          </button>
        ))}
      </div>

      <Notice message={notice} onClose={() => setNotice(null)} />
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được biểu phí. {error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      {data && notFinal && (
        <section className="flex flex-col gap-4 rounded-2xl border border-luna-primary/20 bg-gradient-to-r from-luna-card to-luna-surface p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-luna-primary/10 text-luna-primary">
              <Icon name="warning" className="text-2xl" />
            </span>
            <div>
              <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-luna-text">
                Chưa chốt mức phí — nhập tay, không có số mặc định
                <span className="rounded-full bg-luna-danger-fill px-2 py-0.5 text-xs font-semibold text-luna-danger">Cần chốt</span>
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-luna-body">
                Hệ thống không gán giá trị mặc định cho dải phí ký gửi để tránh rủi ro pháp lý và tài chính. Quản trị viên tự thiết lập từng bậc, kiểm tra dải giá không chồng chéo và gửi
                duyệt; mọi thay đổi được ghi vào nhật ký audit.
              </p>
            </div>
          </div>
          {editable && tiers.length === 0 && (
            <button type="button" onClick={openAdd} className="nx-gold inline-flex min-h-11 shrink-0 items-center gap-2 px-4">
              <Icon name="add_box" className="text-lg" />
              Thêm bậc phí đầu tiên
            </button>
          )}
        </section>
      )}

      <section aria-label="Tổng quan biểu phí" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Bậc phí dự thảo" icon="layers">
          <p className="flex items-baseline gap-2">
            <span className="text-[2rem] font-bold leading-none text-luna-text tabular-nums">{data ? String(tiers.length).padStart(2, '0') : '–'}</span>
            <span className="text-sm font-semibold text-luna-danger">{notFinal ? 'Chưa kích hoạt' : 'Đang áp dụng'}</span>
          </p>
        </Kpi>
        <Kpi label="Dải định giá bao phủ" icon="payments">
          {tiers.length ? (
            <>
              <p className="font-mono text-sm font-semibold text-luna-text">
                {money(tiers[0].min_value)} → {top.max_value === null ? 'trở lên' : money(top.max_value)}
              </p>
              <p className={`flex items-center gap-1.5 text-xs ${gaps.length ? 'text-luna-danger' : 'text-luna-body'}`}>
                <Icon name={gaps.length ? 'error' : 'verified'} className="text-sm!" />
                {gaps.length ? `Có ${gaps.length} khoảng hở, cần lấp trước khi gửi duyệt` : 'Dải giá liên tục, không gián đoạn'}
              </p>
            </>
          ) : (
            <p className="text-sm text-luna-muted">Chưa có bậc nào</p>
          )}
        </Kpi>
        <Kpi label="Phí trung bình" icon="percent">
          <p className="flex items-baseline gap-2">
            <span className="text-[2rem] font-bold leading-none text-luna-primary tabular-nums">{onlineAvg === null ? '—' : `${pct.format(onlineAvg)}%`}</span>
            <span className="text-xs text-luna-muted">Online, chưa gồm VAT</span>
          </p>
          <p className="text-xs text-luna-body">Premium: {premiumAvg === null ? '—' : `${pct.format(premiumAvg)}%`}</p>
        </Kpi>
        <Kpi label="Phiên bản lưu trữ" icon="history_edu">
          <p className="font-mono text-2xl font-bold text-luna-text">{draft ? `v${draft.version}${draft.status === 'DRAFT' ? '-DRAFT' : ''}` : data?.active ? `v${data.active.version}` : '—'}</p>
          <p className="flex items-center gap-1.5 text-xs text-luna-warning">
            <Icon name="lock_clock" className="text-sm!" />
            {draft?.status === 'PENDING_APPROVAL' ? 'Chờ Trưởng Ban Thẩm Định ký duyệt' : 'Soạn xong thì gửi Trưởng Ban Thẩm Định duyệt'}
          </p>
        </Kpi>
      </section>

      <section aria-labelledby="tiers-title" className={`${adminCard} overflow-hidden`}>
        <div className="flex flex-col gap-3 border-b border-white/5 p-5 lg:flex-row lg:items-center lg:justify-between">
          <h2 id="tiers-title" className="flex items-center gap-2 text-xl font-bold text-luna-text">
            Danh sách bậc phí ký gửi
            <span className="rounded bg-luna-card px-2 py-0.5 font-mono text-xs text-luna-body">{tiers.length} mục</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {draft?.status === 'PENDING_APPROVAL' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => feeScheduleService.withdrawFeeSchedule(), 'Đã rút yêu cầu duyệt, bản nháp mở lại để chỉnh sửa.')}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:text-luna-primary disabled:opacity-50"
              >
                <Icon name="undo" className="text-lg" />
                Rút yêu cầu duyệt
              </button>
            ) : (
              <>
                <button type="button" disabled={!editable} onClick={openAdd} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text hover:text-luna-primary disabled:opacity-50">
                  <Icon name="add" className="text-lg" />
                  Thêm bậc
                </button>
                <button
                  type="button"
                  disabled={!tiers.length || gaps.length > 0}
                  title={gaps.length ? 'Lấp khoảng hở giữa các bậc trước khi gửi duyệt' : undefined}
                  onClick={() => {
                    setActionError(null)
                    setPending({ kind: 'submit' })
                  }}
                  className="nx-gold inline-flex min-h-10 items-center gap-2 px-3 disabled:opacity-50"
                >
                  <Icon name="send" className="text-lg" />
                  Gửi phê duyệt
                </button>
              </>
            )}
          </div>
        </div>

        {!data && !error && <div className="m-5 h-40 animate-pulse rounded-lg bg-white/[0.03]" />}
        {data && tiers.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-5 py-14 text-center">
            <Icon name="layers_clear" className="text-4xl text-luna-muted" />
            <p className="text-base font-semibold text-luna-text">Chưa có bậc phí nào</p>
            <p className="max-w-md text-sm text-luna-muted">Biểu phí ký gửi không có giá trị mặc định. Thêm bậc đầu tiên với dải giá thẩm định và tỉ lệ phí cho gói Online và Premium.</p>
            <button type="button" onClick={openAdd} className="nx-gold mt-2 inline-flex min-h-10 items-center gap-2 px-4">
              <Icon name="add" className="text-lg" /> Thêm bậc phí đầu tiên
            </button>
          </div>
        )}
        {tiers.length > 0 && draft && (
          <TierTable
            tiers={tiers}
            status={draft.status}
            readOnly={!editable}
            onEdit={(t) => {
              setActionError(null)
              setPending({ kind: 'edit', tier: t })
            }}
            onDelete={(t) => {
              setActionError(null)
              setPending({ kind: 'delete', tier: t })
            }}
          />
        )}
        {gaps.length > 0 && (
          <ul className="border-t border-luna-danger/20 bg-luna-danger-fill/20 px-5 py-3 text-sm text-luna-danger">
            {gaps.map((g) => (
              <li key={g.after} className="flex items-center gap-2">
                <Icon name="error" className="text-base" />
                Khoảng hở sau {g.after}: {money(g.from)} – {money(g.to)} chưa thuộc bậc nào.
              </li>
            ))}
          </ul>
        )}
        <p className="flex flex-col gap-1 border-t border-white/5 px-5 py-3 font-mono text-xs text-luna-muted sm:flex-row sm:justify-between">
          <span className="flex items-center gap-2">
            <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" />
            Phí tính trên giá trị thẩm định của tài sản ký gửi
          </span>
          <span>Định mức tính theo VND · VAT cấu hình riêng từng bậc</span>
        </p>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="history-title" className={`${adminCard} p-5 sm:p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="history-title" className="flex items-center gap-2 text-lg font-bold text-luna-text">
              <Icon name="history" className="text-xl text-luna-primary" />
              Lịch sử phiên bản biểu phí
            </h2>
            <Link to={ADMIN_PATHS.auditLogs} className="inline-flex items-center gap-1 text-sm font-semibold text-luna-primary hover:text-luna-primary-soft">
              Xem nhật ký audit <Icon name="arrow_forward" className="text-base" />
            </Link>
          </div>
          <ul className="mt-4 flex flex-col gap-3">
            {draft && <HistoryItem item={draft} now={now} />}
            {data?.history.map((h) => <HistoryItem key={h.version} item={h} now={now} />)}
            {data && !draft && data.history.length === 0 && <li className="text-sm text-luna-muted">Chưa có phiên bản nào.</li>}
          </ul>
        </section>
        <section className={`${adminCard} flex flex-col gap-3 p-5 sm:p-6`}>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-luna-body">
            <Icon name="policy" className="text-base text-luna-primary" /> Nguyên tắc pháp lý hệ thống
          </p>
          <h2 className="text-xl font-bold text-luna-text">Không có giá trị mặc định</h2>
          <p className="text-sm leading-6 text-luna-body">
            Mọi bậc phí do Quản trị viên nhập và chỉ có hiệu lực sau khi được duyệt. Hợp đồng ký gửi lưu lại phiên bản biểu phí tại thời điểm ký; thay đổi biểu phí sau đó không áp dụng
            ngược cho hợp đồng đã ký.
          </p>
        </section>
      </div>

      {(pending?.kind === 'add' || pending?.kind === 'edit') && (
        <FeeTierDialog
          tier={pending.kind === 'edit' ? pending.tier : undefined}
          others={tiers.filter((t) => pending.kind !== 'edit' || t.tier_id !== pending.tier.tier_id)}
          today={today()}
          suggestedMin={suggestedMin}
          busy={busy}
          error={actionError}
          onCancel={close}
          onSave={(input: FeeTierInput) =>
            void run(
              () => (pending.kind === 'edit' ? feeScheduleService.updateFeeTier(pending.tier.tier_id, input) : feeScheduleService.addFeeTier(input)),
              pending.kind === 'edit' ? `Đã cập nhật ${input.name}.` : `Đã thêm ${input.name} vào bản nháp.`,
            )
          }
        />
      )}
      {pending?.kind === 'delete' && (
        <DeleteDialog
          tier={pending.tier}
          busy={busy}
          error={actionError}
          onCancel={close}
          onConfirm={() => void run(() => feeScheduleService.deleteFeeTier(pending.tier.tier_id), `Đã xoá ${pending.tier.name} khỏi bản nháp.`)}
        />
      )}
      {pending?.kind === 'submit' && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={close}
          onConfirm={(note) => void run(() => feeScheduleService.submitFeeSchedule(note), 'Đã gửi biểu phí cho Trưởng Ban Thẩm Định phê duyệt.')}
          title={`Gửi phê duyệt biểu phí v${draft?.version ?? ''}`}
          description={`${tiers.length} bậc phí sẽ bị khoá chỉnh sửa cho đến khi có quyết định. Bạn có thể rút yêu cầu để sửa tiếp.`}
          label="Ghi chú cho người duyệt"
          placeholder="Ví dụ: Đề xuất biểu phí ký gửi quý 2/2026, điều chỉnh Tier 2 theo chi phí bảo hiểm vận chuyển…"
          requiredMessage="Vui lòng nhập ghi chú cho người duyệt."
          submitLabel="Gửi phê duyệt"
          tone="primary"
        />
      )}
    </div>
  )
}
