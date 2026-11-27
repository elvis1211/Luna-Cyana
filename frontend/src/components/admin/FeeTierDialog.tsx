// Form thêm / sửa một bậc phí ký gửi v0.8: dải giá trị thẩm định [từ, đến) và phí cố định Online / Premium (đã gồm thuế).
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Icon } from '../common/Icon'
import type { FeeTier, FeeTierInput } from '../../types/feeSchedule'
import { validateTier } from '../../utils/feeTiers'

const vnd = new Intl.NumberFormat('vi-VN')
const digits = (s: string) => s.replace(/\D/g, '')
const fmt = (s: string) => (s ? vnd.format(Number(s)) : '')

interface Draft {
  name: string
  min_value: string
  max_value: string
  open_ended: boolean
  online_fee: string
  premium_fee: string
  note: string
}

const toDraft = (t?: FeeTier, suggestedMin?: number): Draft => ({
  name: t?.name ?? '',
  min_value: t ? String(t.min_value) : suggestedMin != null ? String(suggestedMin) : '',
  max_value: t?.max_value != null ? String(t.max_value) : '',
  open_ended: t ? t.max_value === null : false,
  online_fee: t ? String(t.online_fee) : '',
  premium_fee: t ? String(t.premium_fee) : '',
  note: t?.note ?? '',
})

const num = (s: string) => (s === '' ? NaN : Number(s))

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-bold text-luna-text">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs text-luna-danger">{error}</p> : hint && <p className="mt-1 text-xs text-luna-muted">{hint}</p>}
    </div>
  )
}

const inputCls = (bad?: string) =>
  `mt-1.5 h-11 w-full rounded-lg border bg-luna-bg px-3 text-sm text-luna-text placeholder:text-luna-muted focus:outline-none ${bad ? 'border-luna-danger' : 'border-luna-line focus:border-luna-primary'}`

export function FeeTierDialog({ tier, others, suggestedMin, busy, error, onCancel, onSave }: {
  tier?: FeeTier
  others: FeeTier[]
  suggestedMin?: number
  busy: boolean
  error: string | null
  onCancel: () => void
  onSave: (input: FeeTierInput) => void
}) {
  const [d, setD] = useState<Draft>(() => toDraft(tier, suggestedMin))
  const [touched, setTouched] = useState(false)
  const input: FeeTierInput = {
    name: d.name.trim(),
    min_value: num(d.min_value),
    max_value: d.open_ended ? null : num(d.max_value),
    online_fee: num(d.online_fee),
    premium_fee: num(d.premium_fee),
    note: d.note.trim() || null,
  }
  const errors = validateTier(input, others)
  const show = (k: keyof FeeTierInput) => (touched ? errors[k] : undefined)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(errors).length === 0) onSave(input)
  }
  const money = (k: 'min_value' | 'max_value' | 'online_fee' | 'premium_fee') => ({
    value: fmt(d[k]),
    inputMode: 'numeric' as const,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setD((x) => ({ ...x, [k]: digits(e.target.value) })),
  })

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="fee-tier-title" className="fixed inset-0 z-50 grid place-items-center bg-luna-bg/80 p-4">
      <form onSubmit={submit} className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border border-white/10 bg-luna-surface p-6">
        <h2 id="fee-tier-title" className="flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="request_quote" className="text-xl text-luna-primary" />{tier ? 'Sửa bậc phí' : 'Thêm bậc phí'}</h2>
        <Field id="ft-name" label="Tên bậc" error={show('name')}>
          <input id="ft-name" value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} placeholder="Ví dụ: Từ 5.000.000đ đến dưới 20.000.000đ" className={inputCls(show('name'))} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="ft-min" label="Giá trị từ (đ, bao gồm)" error={show('min_value')}>
            <input id="ft-min" {...money('min_value')} className={inputCls(show('min_value'))} />
          </Field>
          <Field id="ft-max" label="Đến (đ, không bao gồm)" error={show('max_value')}>
            <input id="ft-max" {...money('max_value')} disabled={d.open_ended} className={inputCls(show('max_value'))} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-luna-body">
          <input type="checkbox" checked={d.open_ended} onChange={(e) => setD((x) => ({ ...x, open_ended: e.target.checked }))} className="accent-luna-primary" />Trở lên (bậc cuối, không có trần)
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Field id="ft-online" label="Phí Online (đ)" error={show('online_fee')}>
            <input id="ft-online" {...money('online_fee')} className={inputCls(show('online_fee'))} />
          </Field>
          <Field id="ft-premium" label="Phí Premium (đ)" error={show('premium_fee')}>
            <input id="ft-premium" {...money('premium_fee')} className={inputCls(show('premium_fee'))} />
          </Field>
        </div>
        <Field id="ft-note" label="Ghi chú (tuỳ chọn)">
          <input id="ft-note" value={d.note} onChange={(e) => setD((x) => ({ ...x, note: e.target.value }))} className={inputCls()} />
        </Field>
        <p className="text-xs text-luna-muted">Phí đã gồm thuế. Báo giá đã gửi giữ nguyên phí cũ; bản mới chỉ áp dụng cho báo giá tạo sau khi áp dụng.</p>
        {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className="rounded-lg border border-luna-line px-4 py-2 text-sm text-luna-body">Huỷ</button>
          <button type="submit" disabled={busy} className="nx-gold inline-flex min-h-10 items-center px-4 text-sm disabled:opacity-50">{busy ? 'Đang lưu…' : 'Lưu vào bản nháp'}</button>
        </div>
      </form>
    </div>
  )
}
