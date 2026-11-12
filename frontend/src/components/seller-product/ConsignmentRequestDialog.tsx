import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getErrorMessage } from '../../services/apiError'
import { consignmentService } from '../../services/consignmentService'
import type { ConsignmentDetail, ConsignmentServiceType } from '../../types/consignment'
import { formatDong } from '../../utils/format'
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const desired = reserve.trim() ? Number(reserve) : null
    if (desired !== null && (!Number.isInteger(desired) || desired <= 0)) {
      setError('Giá mong muốn phải là số nguyên VND lớn hơn 0.')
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#010a11]/80 px-4 backdrop-blur-sm" onClick={busy ? undefined : onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="consign-title"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-amber-300/20 bg-[#061b2a] p-6 shadow-[0_24px_60px_rgb(1_10_17/0.7)]"
      >
        <h2 id="consign-title" className="text-xl font-bold text-stone-50">Đăng ký dịch vụ ký gửi</h2>
        <p className="mt-1 text-xs text-stone-400">{productName}</p>

        <div role="radiogroup" aria-label="Loại dịch vụ" className="mt-5 flex flex-col gap-3">
          {(['ONLINE', 'PREMIUM'] as ConsignmentServiceType[]).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={service === key}
              onClick={() => setService(key)}
              className={`rounded-lg border p-4 text-left transition ${service === key ? 'border-amber-300/70 bg-amber-300/[0.07]' : 'border-white/5 bg-[#0a2537] hover:border-amber-300/30'}`}
            >
              <span className={`block text-sm font-bold ${service === key ? 'text-amber-300' : 'text-stone-100'}`}>{SERVICE_LABEL[key]}</span>
              <span className="mt-1 block text-xs leading-5 text-stone-400">{SERVICE_DESC[key]}</span>
            </button>
          ))}
        </div>

        <label htmlFor="desired-reserve" className="mt-5 block text-xs font-bold text-stone-100">
          Giá sàn mong muốn (VND) <span className="font-normal text-stone-500">(tuỳ chọn)</span>
        </label>
        <input
          id="desired-reserve"
          type="number"
          min={1}
          step={100000}
          inputMode="numeric"
          value={reserve}
          onChange={(e) => setReserve(e.target.value)}
          className="mt-2 w-full rounded-lg border border-stone-700 bg-[#03111c] px-3.5 py-2.5 text-sm text-stone-100 focus:border-amber-300 focus:outline-none"
        />
        <p className="mt-1 text-[0.6875rem] text-stone-500">
          {reserve && Number(reserve) > 0 ? formatDong(Number(reserve)) + ' · ' : ''}Chỉ là mong muốn; bộ phận đấu giá đưa ra đề xuất chính thức về giá và phí.
        </p>

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-400/40 bg-red-900/70 px-3 py-2 text-sm text-red-300">{error}</p>}

        <div className="mt-6 flex justify-end gap-3 border-t border-white/5 pt-5">
          <button type="button" onClick={onCancel} disabled={busy} className="nx-ghost min-h-10 px-5">Huỷ</button>
          <button type="submit" disabled={busy} className="nx-gold min-h-10 px-5">{busy ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
        </div>
      </form>
    </div>
  )
}
