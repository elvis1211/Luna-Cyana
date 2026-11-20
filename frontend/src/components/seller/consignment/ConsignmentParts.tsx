import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Dialog } from '../../buyer/room/RoomDialogs'
import { btnGhost, btnPrimary, inputCls, relativeDay } from '../../buyer/buyerStyles'
import { Icon } from '../../common/Icon'
import { money } from '../../guest/lunaFormat'
import { useNow } from '../../../hooks/useNow'
import { pad2 } from '../../../utils/format'
import type { ConsignmentDetail } from '../../../types/consignment'

type StepKey = 'request' | 'proposal' | 'fee' | 'ship' | 'receive' | 'schedule' | 'result'

const STEP_LABEL: Record<StepKey, { label: string; sub: string }> = {
  request: { label: 'Gửi yêu cầu', sub: '' },
  proposal: { label: 'Nhận đề xuất', sub: 'Giá & phí' },
  fee: { label: 'Trả phí dịch vụ', sub: 'VNPAY' },
  ship: { label: 'Gửi hàng về kho', sub: 'Đơn vận chuyển' },
  receive: { label: 'Kho nhận hàng', sub: 'Đối chiếu hiện trạng' },
  schedule: { label: 'Lên lịch phiên', sub: 'Bộ phận đấu giá' },
  result: { label: 'Kết quả', sub: 'Gõ búa / đấu giá lại' },
}

/** Bước hiện tại của hồ sơ; `stopped` = đang dừng do sai lệch / không bán được */
function position(c: ConsignmentDetail): { key: StepKey | null; stopped: boolean; finished: boolean } {
  switch (c.status) {
    case 'SUBMITTED': return { key: 'proposal', stopped: false, finished: false }
    case 'PROPOSED':
    case 'REVISION_REQUESTED': return { key: 'proposal', stopped: false, finished: false }
    case 'ACCEPTED': return { key: 'fee', stopped: false, finished: false }
    case 'FEE_PAID': return { key: c.service_type === 'PREMIUM' ? 'ship' : 'schedule', stopped: false, finished: false }
    case 'INBOUND_CREATED': return { key: 'ship', stopped: false, finished: false }
    case 'RECEIVED': return { key: 'schedule', stopped: false, finished: false }
    case 'DISCREPANCY': return { key: 'receive', stopped: true, finished: false }
    case 'SCHEDULED': return { key: 'result', stopped: false, finished: false }
    case 'UNSOLD': return { key: 'result', stopped: true, finished: true }
    default: return { key: null, stopped: false, finished: false }
  }
}

/** Tiến trình ký gửi: Premium 7 bước, Online 5 bước (bỏ gửi hàng / kho nhận) */
export function ConsignmentStepper({ c }: { c: ConsignmentDetail }) {
  const keys: StepKey[] = c.service_type === 'PREMIUM' ? ['request', 'proposal', 'fee', 'ship', 'receive', 'schedule', 'result'] : ['request', 'proposal', 'fee', 'schedule', 'result']
  const pos = position(c)
  const current = pos.key ? keys.indexOf(pos.key) : -1
  return (
    <section className="rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-luna-primary">Quy trình</p>
          <h2 className="text-lg font-semibold text-luna-text">Tiến trình ký gửi</h2>
        </div>
        <span className="text-xs text-luna-body">{c.service_type === 'PREMIUM' ? 'Gói Premium · gửi hàng về kho Luna Cyana' : 'Gói Online · bạn tự giữ hàng'}</span>
      </div>
      <ol className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4 lg:flex lg:gap-0">
        {keys.map((k, i) => {
          const done = i < current || (i === current && pos.finished && !pos.stopped)
          const now = i === current && !done
          const stop = now && pos.stopped
          const sub = k === 'request' ? relativeDay(c.created_at, true) : k === 'proposal' && c.status === 'PROPOSED' ? 'Chờ bạn phản hồi' : STEP_LABEL[k].sub
          return (
            <li key={k} className="relative flex flex-1 items-start gap-3 lg:flex-col lg:items-center lg:text-center">
              {i > 0 && <span aria-hidden className={`absolute right-1/2 top-4 hidden h-0.5 w-full -translate-x-4 lg:block ${i <= current ? 'bg-luna-primary/60' : 'bg-luna-line'}`} />}
              <span className={`relative z-10 grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${stop ? 'bg-luna-danger text-luna-on-primary' : done ? 'bg-luna-primary text-luna-on-primary' : now ? 'bg-luna-surface text-luna-primary ring-2 ring-luna-primary' : 'bg-luna-elevated text-luna-body'}`}>
                {stop ? <Icon name="priority_high" className="text-base" /> : done ? <Icon name="check" className="text-base" /> : i + 1}
              </span>
              <span className="min-w-0 lg:mt-2 lg:px-1">
                <span className={`block text-sm font-semibold ${stop ? 'text-luna-danger' : now ? 'text-luna-primary' : done ? 'text-luna-text' : 'text-luna-body'}`}>{STEP_LABEL[k].label}</span>
                {sub && <span className="block text-[11px] text-luna-body">{sub}</span>}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function PriceTile({ icon, label, value, note, accent, valueText }: { icon: string; label: string; value?: number | null; note: string; accent?: boolean; valueText?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 rounded-luna-sm border p-4 ${accent ? 'border-luna-primary/50 bg-luna-primary/5' : 'border-luna-line bg-luna-surface/50'}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-luna-body">{label}</p>
      <p className={`luna-num flex items-center gap-2 text-xl font-bold ${accent ? 'text-luna-primary' : 'text-luna-text'}`}>
        <Icon name={icon} className="text-lg text-luna-primary" />
        {valueText ?? (value != null ? money(value) : 'Không áp dụng')}
      </p>
      <p className="text-xs leading-relaxed text-luna-body">{note}</p>
    </div>
  )
}

/** Đồng hồ đếm ngược hạn phản hồi đề xuất */
export function Deadline({ until }: { until: string }) {
  const now = useNow(1000)
  const left = Math.max(0, Date.parse(until) - now)
  const s = Math.floor(left / 1000)
  const urgent = left < 6 * 3_600_000
  return (
    <div className={`flex shrink-0 items-center gap-4 rounded-luna-sm border px-5 py-4 ${urgent ? 'border-luna-danger/50 bg-luna-danger-fill/40' : 'border-luna-primary/40 bg-luna-primary/10'}`}>
      <Icon name="hourglass_top" className={`text-3xl ${urgent ? 'text-luna-danger' : 'text-luna-primary-soft'}`} />
      <div>
        <p className={`text-[11px] font-semibold uppercase tracking-wider ${urgent ? 'text-luna-danger' : 'text-luna-primary-soft'}`}>Hạn phản hồi đề xuất</p>
        <p className="luna-num text-2xl font-bold text-luna-text">{left ? `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}` : 'Đã hết hạn'}</p>
        <p className="text-[11px] text-luna-body">Hạn chót {relativeDay(until, true)}</p>
      </div>
    </div>
  )
}

/** Hộp thoại nhập ghi chú bắt buộc (chấp nhận / khiếu nại sai lệch) */
export function NoteDialog({ title, description, label, placeholder, submitLabel, danger, busy, error, onCancel, onConfirm }: {
  title: string
  description: ReactNode
  label: string
  placeholder: string
  submitLabel: string
  danger?: boolean
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: (note: string) => void
}) {
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (note.trim()) onConfirm(note.trim())
  }
  return (
    <Dialog onClose={onCancel} busy={busy} labelledBy="note-dialog-title" tone={danger ? 'alert' : 'cyan'}>
      <form onSubmit={submit} noValidate>
        <h2 id="note-dialog-title" className="text-lg font-semibold text-luna-text">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-luna-body">{description}</p>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-luna-body">{label} <span className="text-luna-danger">*</span></span>
          <textarea rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={placeholder} className={`${inputCls} resize-y leading-relaxed ${touched && !note.trim() ? '!border-luna-danger' : ''}`} />
        </label>
        {touched && !note.trim() && <p className="mt-1 text-xs text-luna-danger">Vui lòng nhập nội dung.</p>}
        {error && <p role="alert" className="mt-3 rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/40 px-3 py-2 text-sm text-luna-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>Huỷ</button>
          <button type="submit" disabled={busy} className={danger ? 'inline-flex items-center gap-2 rounded-luna-sm bg-luna-danger px-5 py-2.5 text-sm font-semibold text-luna-on-primary transition hover:brightness-110 disabled:opacity-50' : btnPrimary}>
            {busy ? 'Đang gửi…' : submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

