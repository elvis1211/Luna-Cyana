import { useState } from 'react'
import type { FormEvent } from 'react'
import { getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import type { ConsignmentDetail, ConsignmentServiceType } from '../../types/consignment'
import { Dialog } from '../buyer/room/RoomDialogs'
import { btnGhost, btnPrimary, inputCls, labelCls } from '../buyer/buyerStyles'
import { Icon } from '../common/Icon'
import { money } from '../guest/lunaFormat'
import { SERVICE_DESC, SERVICE_LABEL } from './consignmentLabels'

/** Seller chọn Online / Premium cho sản phẩm đã duyệt trong Kho Ký Gửi (BR-CON-01, BR-INV-06). */
export function ConsignmentRequestDialog({
  productId,
  productName,
  onCancel,
  onCreated,
}: {
  productId: string
  productName: string
  onCancel: () => void
  onCreated: (created: ConsignmentDetail) => void
}) {
  const [service, setService] = useState<ConsignmentServiceType>('ONLINE')
  const [reserve, setReserve] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    // Bắt buộc: sản phẩm Kho Ký Gửi không nhập giá lúc thêm vào kho, đây là nơi duy nhất người bán khai báo giá
    const desired = Number(reserve)
    if (!reserve.trim() || !Number.isInteger(desired) || desired <= 0) {
      setError('Nhập giá sàn mong muốn (số nguyên VND lớn hơn 0).')
      document.getElementById('consign-reserve')?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      onCreated(await consignmentService.createConsignment({ product_id: productId, service_type: service, desired_reserve: desired }))
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <Dialog onClose={onCancel} busy={busy} labelledBy="consign-title">
      <form onSubmit={submit} noValidate>
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-luna-primary"><Icon name="gavel" className="text-2xl" /></span>
          <div className="min-w-0">
            <h2 id="consign-title" className="text-lg font-semibold text-luna-text">Đăng ký ký gửi đấu giá</h2>
            <p className="mt-0.5 line-clamp-2 text-sm text-luna-body">{productName}</p>
          </div>
        </div>

        <div role="radiogroup" aria-label="Loại dịch vụ" className="mt-5 flex flex-col gap-3">
          {(['ONLINE', 'PREMIUM'] as ConsignmentServiceType[]).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={service === key}
              onClick={() => setService(key)}
              className={`flex items-start gap-3 rounded-luna-sm border p-4 text-left transition ${service === key ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line hover:border-luna-primary/40'}`}
            >
              <Icon name={key === 'PREMIUM' ? 'star' : 'public'} className={`mt-0.5 text-xl ${service === key ? 'text-luna-primary' : 'text-luna-body'}`} />
              <span>
                <span className={`block text-sm font-semibold ${service === key ? 'text-luna-primary' : 'text-luna-text'}`}>{SERVICE_LABEL[key]}</span>
                <span className="mt-1 block text-xs leading-relaxed text-luna-body">{SERVICE_DESC[key]}</span>
              </span>
            </button>
          ))}
        </div>

        <label className="mt-5 block">
          <span className={labelCls}>Giá sàn mong muốn (VND)<span className="normal-case tracking-normal text-luna-danger">Bắt buộc</span></span>
          <input id="consign-reserve" type="number" min={1} step={100000} inputMode="numeric" required value={reserve} onChange={(e) => setReserve(e.target.value)} className={inputCls} />
        </label>
        <p className="mt-1.5 text-xs text-luna-body">
          {reserve && Number(reserve) > 0 && <span className="luna-num text-luna-text">{money(Number(reserve))} · </span>}
          Mức thấp nhất bạn chấp nhận bán. Bộ phận đấu giá dựa vào đây để đề xuất chính thức về giá và phí.
        </p>

        {error && <p role="alert" className="mt-4 rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/40 px-3 py-2 text-sm text-luna-danger">{error}</p>}

        <div className="mt-6 flex justify-end gap-2 border-t border-luna-line pt-5">
          <button type="button" onClick={onCancel} disabled={busy} className={btnGhost}>Huỷ</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
        </div>
      </form>
    </Dialog>
  )
}
