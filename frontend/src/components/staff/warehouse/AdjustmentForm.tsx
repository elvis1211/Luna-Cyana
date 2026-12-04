// Form tạo yêu cầu điều chỉnh giá trị tồn kho hiện vật, kèm tệp bằng chứng.
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../../common/Icon'
import type { AdjustmentInput, AdjustmentType, VaultItem } from '../../../types/inventoryAdjustment'
import { ADJ_TYPE } from './adjustmentConfig'

const vnd = new Intl.NumberFormat('vi-VN')
const MIN_REASON = 20
const MAX_FILES = 5
const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = /^(image\/(jpeg|png|webp)|application\/pdf)$/
const size = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.round(b / 1000)} KB`)

export function AdjustmentForm({
  items,
  threshold,
  busy,
  serverError,
  onSubmit,
}: {
  items: VaultItem[] | null
  threshold: number | null
  busy: boolean
  serverError: string | null
  onSubmit: (input: AdjustmentInput) => Promise<boolean>
}) {
  const [itemId, setItemId] = useState('')
  const [type, setType] = useState<AdjustmentType | null>(null)
  const [direction, setDirection] = useState<'DECREASE' | 'INCREASE'>('DECREASE')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const item = items?.find((i) => i.item_id === itemId) ?? null
  const value = Number(amount || 0)
  const negative = type === 'DECREASE' || type === 'WRITE_OFF' || (type === 'COUNT_DIFF' && direction === 'DECREASE')
  const needsL2 = threshold !== null && value >= threshold
  const errors = {
    item: !item ? 'Chọn hiện vật trong kho.' : null,
    type: !type ? 'Chọn loại điều chỉnh.' : null,
    amount: !(value > 0) ? 'Nhập giá trị điều chỉnh.' : item && negative && value > item.insured_value ? 'Giá trị giảm vượt giá trị bảo hiểm hiện tại.' : null,
    reason: reason.trim().length < MIN_REASON ? `Lý do tối thiểu ${MIN_REASON} ký tự.` : null,
    files: files.length === 0 ? 'Đính kèm ít nhất một bằng chứng (ảnh hoặc PDF).' : null,
  }
  const show = (k: keyof typeof errors) => (touched ? errors[k] : null)

  function addFiles(list: FileList | null) {
    if (!list) return
    const next = [...files]
    for (const f of Array.from(list)) {
      if (!ACCEPT.test(f.type)) {
        setFileError(`"${f.name}" không phải ảnh JPG/PNG/WEBP hoặc PDF.`)
        continue
      }
      if (f.size > MAX_BYTES) {
        setFileError(`"${f.name}" vượt 10 MB.`)
        continue
      }
      if (next.length >= MAX_FILES) {
        setFileError(`Tối đa ${MAX_FILES} tệp.`)
        break
      }
      if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f)
    }
    setFiles(next)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (Object.values(errors).some(Boolean) || !type) return
    const ok = await onSubmit({ item_id: itemId, type, amount: value, direction, reason: reason.trim(), evidence: files })
    if (ok) {
      setItemId('')
      setType(null)
      setAmount('')
      setReason('')
      setFiles([])
      setTouched(false)
      setFileError(null)
    }
  }

  const label = 'text-xs font-medium uppercase tracking-wider text-luna-body'
  const field = 'w-full rounded-lg border bg-luna-bg px-3 text-sm text-luna-text placeholder:text-luna-muted focus:outline-none [color-scheme:dark]'
  const border = (bad: string | null) => (bad ? 'border-luna-danger' : 'border-luna-line focus:border-luna-primary')

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor="adj-item" className={label}>
          Hiện vật trong kho <span className="text-luna-danger">*</span>
        </label>
        <select id="adj-item" value={itemId} onChange={(e) => setItemId(e.target.value)} className={`${field} ${border(show('item'))} mt-1.5 h-11`}>
          <option value="">{items ? 'Chọn hiện vật…' : 'Đang tải…'}</option>
          {items?.map((i) => (
            <option key={i.item_id} value={i.item_id}>
              {i.name}
            </option>
          ))}
        </select>
        {show('item') && <p className="mt-1 text-xs text-luna-danger">{show('item')}</p>}
        {item && (
          <div className="mt-2 flex gap-3 rounded-lg border border-white/5 bg-luna-bg p-3">
            {item.image_url && <img src={item.image_url} alt="" className="size-12 shrink-0 rounded-md object-cover" />}
            <div className="min-w-0 text-xs leading-5">
              <p className="text-sm font-semibold text-luna-text">{item.name}</p>
              <p className="text-luna-body">
                Giá trị bảo hiểm: <b className="text-luna-text">{vnd.format(item.insured_value)} đ</b>
              </p>
              <p className="line-clamp-2 text-luna-primary" title={item.condition}>
                {item.location} · {item.condition}
              </p>
            </div>
          </div>
        )}
      </div>

      <fieldset>
        <legend className={label}>
          Loại điều chỉnh <span className="text-luna-danger">*</span>
        </legend>
        <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(Object.keys(ADJ_TYPE) as AdjustmentType[]).map((t) => (
            <label
              key={t}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition ${
                type === t ? 'border-luna-primary/60 bg-luna-primary/10 text-luna-primary' : 'border-white/5 bg-luna-bg text-luna-text hover:border-white/15'
              }`}
            >
              <input type="radio" name="adj-type" className="sr-only" checked={type === t} onChange={() => setType(t)} />
              <Icon name={ADJ_TYPE[t].icon} className="text-lg" />
              {ADJ_TYPE[t].label}
            </label>
          ))}
        </div>
        {show('type') && <p className="mt-1 text-xs text-luna-danger">{show('type')}</p>}
        {type === 'COUNT_DIFF' && (
          <div role="radiogroup" aria-label="Chiều sai lệch" className="mt-2 flex gap-2 text-sm">
            {(
              [
                ['DECREASE', 'Thiếu so với sổ'],
                ['INCREASE', 'Thừa so với sổ'],
              ] as const
            ).map(([d, l]) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={direction === d}
                onClick={() => setDirection(d)}
                className={`min-h-9 rounded-md px-3 font-semibold ${direction === d ? 'bg-luna-card text-luna-primary' : 'text-luna-body'}`}
              >
                {l}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      <div>
        <label htmlFor="adj-amount" className={label}>
          Giá trị điều chỉnh (đ) <span className="text-luna-danger">*</span>
        </label>
        <div className="relative mt-1.5">
          <span className={`absolute left-3 top-1/2 -translate-y-1/2 luna-num text-lg font-bold ${negative ? 'text-luna-danger' : 'text-luna-success'}`}>{type ? (negative ? '−' : '+') : ''}</span>
          <input
            id="adj-amount"
            inputMode="numeric"
            value={amount ? vnd.format(Number(amount)) : ''}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 13))}
            placeholder="0"
            className={`${field} ${border(show('amount'))} luna-num h-12 pl-8 pr-8 text-right text-lg font-semibold tracking-tight`}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-luna-muted">đ</span>
        </div>
        {show('amount') && <p className="mt-1 text-xs text-luna-danger">{show('amount')}</p>}
        {needsL2 && (
          <p className="mt-2 flex items-start gap-2 rounded-lg border border-luna-warning/40 bg-luna-warning/[0.06] px-3 py-2 text-xs leading-5 text-luna-warning">
            <Icon name="group" className="text-base" />
            Từ {vnd.format(threshold!)} đ cần 2 người duyệt khác nhau: sau khi có người duyệt L1, yêu cầu chuyển cho người duyệt thứ hai.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="adj-reason" className={`${label} flex justify-between`}>
          <span>
            Lý do <span className="text-luna-danger">*</span>
          </span>
          <span className={`luna-num normal-case tracking-normal ${reason.trim().length >= MIN_REASON ? 'text-luna-primary' : 'text-luna-muted'}`}>
            {reason.trim().length} / {MIN_REASON} ký tự tối thiểu
          </span>
        </label>
        <textarea
          id="adj-reason"
          rows={4}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: Phát hiện vết xước 2mm trên vành bezel tại đợt kiểm kê định kỳ; giảm giá trị theo biên bản thẩm định độc lập…"
          className={`${field} ${border(show('reason'))} mt-1.5 resize-y py-2.5 leading-6`}
        />
        {show('reason') && <p className="mt-1 text-xs text-luna-danger">{show('reason')}</p>}
      </div>

      <div>
        <p className={`${label} flex justify-between`}>
          <span>
            Bằng chứng đính kèm <span className="text-luna-danger">*</span>
          </span>
          <span className="luna-num normal-case tracking-normal text-luna-muted">
            {files.length}/{MAX_FILES} tệp
          </span>
        </p>
        <ul className="mt-1.5 flex flex-col gap-1.5">
          {files.map((f) => (
            <li key={f.name + f.size} className="flex items-center gap-3 rounded-lg border border-white/5 bg-luna-bg px-3 py-2">
              <Icon name={f.type === 'application/pdf' ? 'picture_as_pdf' : 'image'} className="text-xl text-luna-primary" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-luna-text">{f.name}</span>
                <span className="luna-num text-[11px] text-luna-muted">{size(f.size)}</span>
              </span>
              <button type="button" aria-label={`Bỏ ${f.name}`} onClick={() => setFiles(files.filter((x) => x !== f))} className="grid size-8 place-items-center rounded-md text-luna-muted hover:text-luna-danger">
                <Icon name="close" className="text-lg" />
              </button>
            </li>
          ))}
        </ul>
        <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" aria-label="Chọn tệp bằng chứng" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            setFileError(null)
            addFiles(e.dataTransfer.files)
          }}
          className={`mt-1.5 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-sm transition ${
            dragging ? 'border-luna-primary bg-luna-primary/5 text-luna-primary' : show('files') ? 'border-luna-danger text-luna-danger' : 'border-white/15 text-luna-body hover:border-luna-primary/50 hover:text-luna-primary'
          }`}
        >
          <Icon name="add_a_photo" className="text-xl" />
          Kéo thả hoặc chọn ảnh niêm phong / biên bản PDF (≤ 10 MB)
        </button>
        {(fileError || show('files')) && <p className="mt-1 text-xs text-luna-danger">{fileError ?? show('files')}</p>}
      </div>

      {serverError && (
        <p role="alert" className="flex items-center gap-2 text-sm text-luna-danger">
          <Icon name="error" className="text-base" /> {serverError}
        </p>
      )}
      <button type="submit" disabled={busy} className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-4 disabled:opacity-60">
        <Icon name="send" className="text-lg" />
        {busy ? 'Đang gửi…' : 'Gửi yêu cầu điều chỉnh'}
      </button>
      <p className="flex items-start gap-2 text-xs text-luna-muted">
        <Icon name="lock" className="text-sm!" />
        {threshold === null ? 'Điều chỉnh có hiệu lực ngay khi gửi; hãy kiểm tra kỹ giá trị và bằng chứng.' : 'Bạn sẽ không thể tự duyệt yêu cầu do mình tạo.'}
      </p>
    </form>
  )
}
