// Form thêm / sửa một bậc phí ký gửi. Không có giá trị mặc định: mọi ô để trống cho đến khi Admin nhập.
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from '../common/Icon'
import type { FeeTier, FeeTierInput } from '../../types/feeSchedule'
import { validateTier } from '../../utils/feeTiers'

const vnd = new Intl.NumberFormat('vi-VN')
const digits = (s: string) => s.replace(/\D/g, '')
const fmtMoney = (s: string) => (s ? vnd.format(Number(s)) : '')

interface Draft {
  name: string
  min_value: string
  max_value: string
  open_ended: boolean
  online_rate: string
  premium_rate: string
  vat_rate: string
  effective_from: string
  note: string
}

const toDraft = (t?: FeeTier): Draft => ({
  name: t?.name ?? '',
  min_value: t ? String(t.min_value) : '',
  max_value: t?.max_value != null ? String(t.max_value) : '',
  open_ended: t ? t.max_value === null : false,
  online_rate: t ? String(t.online_rate) : '',
  premium_rate: t ? String(t.premium_rate) : '',
  vat_rate: t ? String(t.vat_rate) : '',
  effective_from: t?.effective_from ?? '',
  note: t?.note ?? '',
})

const rate = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')))

function Field({ id, label, error, children, hint }: { id: string; label: string; error?: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-bold text-luna-text">
        {label} <span className="text-luna-danger">*</span>
      </label>
      {children}
      {error ? <p className="mt-1 text-xs text-luna-danger">{error}</p> : hint && <p className="mt-1 text-xs text-luna-muted">{hint}</p>}
    </div>
  )
}

const inputCls = (bad?: string) =>
  `mt-1.5 h-11 w-full rounded-lg border bg-luna-bg px-3 text-sm text-luna-text placeholder:text-luna-muted focus:outline-none [color-scheme:dark] ${
    bad ? 'border-luna-danger' : 'border-luna-line focus:border-luna-primary'
  }`

export function FeeTierDialog({
  tier,
  others,
  today,
  suggestedMin,
  busy,
  error,
  onCancel,
  onSave,
}: {
  tier?: FeeTier
  others: FeeTier[]
  today: string
  /** Gợi ý giá trị "từ" = giá trị "đến" của bậc cao nhất + 1 (chỉ hiện làm gợi ý, không tự điền) */
  suggestedMin: number | null
  busy: boolean
  error: string | null
  onCancel: () => void
  onSave: (input: FeeTierInput) => void
}) {
  const [d, setD] = useState<Draft>(() => toDraft(tier))
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  const input: FeeTierInput = {
    name: d.name,
    min_value: d.min_value === '' ? NaN : Number(d.min_value),
    max_value: d.open_ended ? null : d.max_value === '' ? NaN : Number(d.max_value),
    online_rate: rate(d.online_rate),
    premium_rate: rate(d.premium_rate),
    vat_rate: rate(d.vat_rate),
    effective_from: d.effective_from,
    note: d.note.trim() || null,
  }
  const errors = touched ? validateTier(input, others, today) : {}
  if (touched && !d.open_ended && d.max_value === '') errors.max_value = 'Nhập giá trị đến hoặc chọn "trở lên".'
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    const errs = validateTier(input, others, today)
    if (Object.keys(errs).length || (!d.open_ended && d.max_value === '')) return
    onSave({ ...input, name: input.name.trim() })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="tier-title"
        onSubmit={submit}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-luna-primary/10 bg-luna-surface p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="tier-title" className="text-xl font-bold text-luna-text">{tier ? `Sửa ${tier.name}` : 'Thêm bậc phí ký gửi'}</h2>
        <p className="mt-1 text-sm text-luna-muted">Không có số mặc định. Dải giá phải liền mạch với các bậc khác và không chồng lên nhau.</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field id="tier-name" label="Tên bậc phí" error={errors.name}>
              <input id="tier-name" autoFocus maxLength={60} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ví dụ: Tier 3" className={inputCls(errors.name)} />
            </Field>
          </div>
          <Field
            id="tier-min"
            label="Giá trị thẩm định từ (đ)"
            error={errors.min_value}
            hint={suggestedMin !== null && !tier ? `Liền mạch với bậc trước: ${vnd.format(suggestedMin)} đ` : undefined}
          >
            <input id="tier-min" inputMode="numeric" value={fmtMoney(d.min_value)} onChange={(e) => set({ min_value: digits(e.target.value) })} placeholder="0" className={`${inputCls(errors.min_value)} text-right font-mono`} />
          </Field>
          <Field id="tier-max" label="Đến (đ)" error={errors.max_value}>
            <input
              id="tier-max"
              inputMode="numeric"
              disabled={d.open_ended}
              value={d.open_ended ? '' : fmtMoney(d.max_value)}
              onChange={(e) => set({ max_value: digits(e.target.value) })}
              placeholder={d.open_ended ? 'Trở lên' : '0'}
              className={`${inputCls(errors.max_value)} text-right font-mono disabled:opacity-50`}
            />
            <label className="mt-1.5 flex items-center gap-2 text-xs text-luna-body">
              <input type="checkbox" checked={d.open_ended} onChange={(e) => set({ open_ended: e.target.checked })} className="size-4 accent-luna-primary" />
              Không giới hạn trên (trở lên)
            </label>
          </Field>
          {(
            [
              ['online_rate', 'Phí Online (%)'],
              ['premium_rate', 'Phí Premium (%)'],
              ['vat_rate', 'Thuế VAT (%)'],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} id={`tier-${key}`} label={label} error={errors[key]}>
              <input
                id={`tier-${key}`}
                inputMode="decimal"
                value={d[key]}
                onChange={(e) => set({ [key]: e.target.value.replace(/[^\d.,]/g, '') })}
                placeholder="—"
                className={`${inputCls(errors[key])} text-right font-mono`}
              />
            </Field>
          ))}
          <Field id="tier-from" label="Hiệu lực từ" error={errors.effective_from}>
            <input id="tier-from" type="date" min={today} value={d.effective_from} onChange={(e) => set({ effective_from: e.target.value })} className={inputCls(errors.effective_from)} />
          </Field>
          <div className="sm:col-span-2">
            <label htmlFor="tier-note" className="block text-xs font-bold text-luna-text">Ghi chú</label>
            <input id="tier-note" maxLength={120} value={d.note} onChange={(e) => set({ note: e.target.value })} placeholder="Ví dụ: Dải giá thông dụng" className={inputCls()} />
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 flex items-start gap-2 text-sm text-luna-danger">
            <Icon name="error" className="text-base" />
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="min-h-10 rounded-lg border border-white/10 px-4 text-sm font-semibold text-luna-text hover:text-luna-primary disabled:opacity-50">
            Huỷ
          </button>
          <button type="submit" disabled={busy} className="nx-gold min-h-10 px-4 disabled:opacity-60">
            {busy ? 'Đang lưu…' : tier ? 'Lưu bậc phí' : 'Thêm bậc phí'}
          </button>
        </div>
      </form>
    </div>
  )
}
