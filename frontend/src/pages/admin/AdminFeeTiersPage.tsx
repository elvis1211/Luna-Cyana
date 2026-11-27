import { useEffect, useState } from 'react'
import { Icon } from '../../components/common/Icon'
import { Notice } from '../../components/admin/staffAdminUi'
import { adminCard } from '../../components/admin/staffAdminConfig'
import { FeeTierDialog } from '../../components/admin/FeeTierDialog'
import { RejectReviewDialog } from '../../components/staff/common/RejectReviewDialog'
import { getErrorMessage } from '../../services/apiError'
import { feeScheduleService } from '../../services/feeScheduleService'
import type { FeeSchedule, FeeScheduleOverview, FeeTier, FeeTierInput } from '../../types/feeSchedule'
import { coverageIssues, sortTiers } from '../../utils/feeTiers'
import { formatViDateTime } from '../../utils/format'

const vnd = new Intl.NumberFormat('vi-VN')
const money = (n: number) => `${vnd.format(n)} đ`
const range = (t: FeeTier) => (t.max_value === null ? `Từ ${money(t.min_value)} trở lên` : `${money(t.min_value)} đến dưới ${money(t.max_value)}`)

type Pending = { kind: 'add' } | { kind: 'edit'; tier: FeeTier } | { kind: 'delete'; tier: FeeTier } | { kind: 'publish' } | null

function TierTable({ tiers, editable, onEdit, onDelete }: { tiers: FeeTier[]; editable: boolean; onEdit?: (t: FeeTier) => void; onDelete?: (t: FeeTier) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-xs uppercase tracking-wider text-luna-body">
          <tr><th className="py-2 pr-3">Bậc</th><th className="py-2 pr-3">Giá trị thẩm định</th><th className="py-2 pr-3 text-right">Online</th><th className="py-2 pr-3 text-right">Premium</th>{editable && <th className="py-2" />}</tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {sortTiers(tiers).map((t, i) => (
            <tr key={t.tier_id ?? `${t.min_value}`}>
              <td className="py-3 pr-3"><span className="font-semibold text-luna-text">{t.code ?? `TIER_${i + 1}`}</span><span className="block text-xs text-luna-muted">{t.name}</span></td>
              <td className="py-3 pr-3 text-luna-body">{range(t)}</td>
              <td className="py-3 pr-3 text-right font-semibold text-luna-text">{money(t.online_fee)}</td>
              <td className="py-3 pr-3 text-right font-semibold text-luna-text">{money(t.premium_fee)}</td>
              {editable && (
                <td className="py-3 text-right">
                  <button type="button" onClick={() => onEdit?.(t)} aria-label={`Sửa ${t.name}`} className="p-1 text-luna-body hover:text-luna-primary"><Icon name="edit" className="text-lg" /></button>
                  <button type="button" onClick={() => onDelete?.(t)} aria-label={`Xoá ${t.name}`} className="p-1 text-luna-body hover:text-luna-danger"><Icon name="delete" className="text-lg" /></button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ScheduleMeta({ s }: { s: FeeSchedule }) {
  return (
    <p className="text-xs text-luna-muted">
      {s.version} · tạo bởi {s.created_by}
      {s.published_at && ` · áp dụng ${formatViDateTime(s.published_at)}${s.published_by ? ` bởi ${s.published_by}` : ''}`}
      {s.archived_at && ` · thay thế ${formatViDateTime(s.archived_at)}`}
      {s.note && ` · “${s.note}”`}
    </p>
  )
}

/**
 * Biểu phí dịch vụ ký gửi (v0.8 mục 5.2, 7.5): phí cố định theo bậc Giá trị thị trường thẩm định, riêng Online và Premium.
 * Admin sửa trên bản nháp rồi áp dụng (bắt buộc ghi chú). Báo giá lưu phiên bản biểu phí lúc gửi nên áp dụng bản mới không đổi
 * nghĩa vụ của hồ sơ cũ (mục 5.3). Chưa áp dụng bản nào thì hệ thống dùng mức trong cấu hình.
 */
export function AdminFeeTiersPage() {
  const [data, setData] = useState<FeeScheduleOverview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    feeScheduleService.getConsignmentFeeSchedule().then(setData).catch((e) => setLoadError(getErrorMessage(e)))
  }, [])

  const run = async (fn: () => Promise<FeeScheduleOverview>, message: string) => {
    setBusy(true)
    setActionError(null)
    try {
      setData(await fn())
      setPending(null)
      setNotice(message)
    } catch (e) {
      setActionError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (!data) return loadError ? <p role="alert" className="text-sm text-luna-danger">{loadError}</p> : <div className={`${adminCard} h-96 animate-pulse`} />

  const draft = data.draft
  const base = data.active?.tiers ?? data.config_default?.tiers ?? []
  const issues = draft ? coverageIssues(draft.tiers) : []
  const sortedDraft = draft ? sortTiers(draft.tiers) : []
  const lastMax = sortedDraft.length ? sortedDraft[sortedDraft.length - 1].max_value : null

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Biểu phí ký gửi</h1>
          <p className="mt-1 text-sm text-luna-body">Phí cố định theo bậc giá trị thẩm định. Hoa hồng đấu giá 6% và phí Mua trên sàn 6% + 3.000đ không chỉnh ở đây.</p>
        </div>
        {!draft && (
          <button type="button" onClick={() => { setActionError(null); setPending({ kind: 'add' }) }} className="nx-gold inline-flex min-h-10 items-center gap-2 px-4 text-sm">
            <Icon name="edit_note" className="text-lg" />Thêm bậc (tạo bản nháp)
          </button>
        )}
      </header>
      <Notice message={notice} onClose={() => setNotice(null)} />

      <section className={`${adminCard} flex flex-col gap-3 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-luna-text">{data.active ? 'Đang áp dụng' : 'Đang dùng mức trong cấu hình'}</h2>
          {data.active && <ScheduleMeta s={data.active} />}
        </div>
        <TierTable tiers={base} editable={false} />
      </section>

      {draft && (
        <section className={`${adminCard} flex flex-col gap-3 border-luna-primary/30 p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-luna-text">Bản nháp {draft.version}</h2>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setActionError(null); setPending({ kind: 'add' }) }} className="rounded-lg border border-luna-line px-3 py-1.5 text-sm text-luna-text hover:border-luna-primary/60"><Icon name="add" className="text-base" />Thêm bậc</button>
              <button type="button" disabled={busy} onClick={() => void run(() => feeScheduleService.discardDraft(), 'Đã bỏ bản nháp.')} className="rounded-lg border border-luna-line px-3 py-1.5 text-sm text-luna-body">Bỏ bản nháp</button>
              <button type="button" disabled={busy || issues.length > 0} onClick={() => { setActionError(null); setPending({ kind: 'publish' }) }} className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">Áp dụng</button>
            </div>
          </div>
          <TierTable tiers={draft.tiers} editable onEdit={(t) => { setActionError(null); setPending({ kind: 'edit', tier: t }) }} onDelete={(t) => { setActionError(null); setPending({ kind: 'delete', tier: t }) }} />
          {issues.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-lg border border-luna-danger/30 bg-luna-danger-fill/30 p-3 text-xs text-luna-danger">
              {issues.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
        </section>
      )}

      {data.history.length > 0 && (
        <section className={`${adminCard} flex flex-col gap-3 p-5`}>
          <h2 className="text-lg font-semibold text-luna-text">Lịch sử</h2>
          <ul className="flex flex-col gap-3">
            {data.history.map((h) => (
              <li key={h.version} className="flex flex-col gap-2 rounded-lg border border-white/5 p-3">
                <ScheduleMeta s={h} />
                <TierTable tiers={h.tiers} editable={false} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {actionError && !pending && <p role="alert" className="text-sm text-luna-danger">{actionError}</p>}

      {(pending?.kind === 'add' || pending?.kind === 'edit') && (
        <FeeTierDialog
          tier={pending.kind === 'edit' ? pending.tier : undefined}
          others={(draft?.tiers ?? base).filter((t) => pending.kind !== 'edit' || t.tier_id !== pending.tier.tier_id)}
          suggestedMin={pending.kind === 'add' ? lastMax ?? undefined : undefined}
          busy={busy}
          error={actionError}
          onCancel={() => setPending(null)}
          onSave={(input: FeeTierInput) => void run(
            () => (pending.kind === 'edit' && pending.tier.tier_id ? feeScheduleService.updateFeeTier(pending.tier.tier_id, input) : feeScheduleService.addFeeTier(input)),
            pending.kind === 'edit' ? `Đã cập nhật ${input.name}.` : `Đã thêm ${input.name} vào bản nháp.`,
          )}
        />
      )}
      {pending?.kind === 'delete' && pending.tier.tier_id && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={() => setPending(null)}
          onConfirm={() => void run(() => feeScheduleService.deleteFeeTier(pending.tier.tier_id!), `Đã xoá ${pending.tier.name} khỏi bản nháp.`)}
          title="Xoá bậc phí"
          description={`Xoá "${pending.tier.name}" khỏi bản nháp. Bản đang áp dụng không đổi.`}
          label="Lý do xoá"
          placeholder="Ví dụ: Gộp vào bậc trên"
          requiredMessage="Nhập lý do."
          submitLabel="Xoá bậc"
        />
      )}
      {pending?.kind === 'publish' && (
        <RejectReviewDialog
          busy={busy}
          error={actionError}
          onCancel={() => setPending(null)}
          onConfirm={(note) => void run(() => feeScheduleService.publishFeeSchedule(note), 'Đã áp dụng biểu phí mới. Báo giá tạo từ giờ dùng bản này.')}
          title="Áp dụng biểu phí"
          description="Bản đang áp dụng chuyển vào lịch sử. Báo giá đã gửi giữ nguyên phí cũ."
          label="Ghi chú (bắt buộc)"
          placeholder="Ví dụ: Điều chỉnh theo quyết định ngày…"
          requiredMessage="Nhập ghi chú khi áp dụng biểu phí."
          submitLabel="Áp dụng"
          tone="primary"
        />
      )}
    </div>
  )
}
