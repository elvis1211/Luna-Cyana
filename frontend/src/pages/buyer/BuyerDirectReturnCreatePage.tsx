import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { money } from '../../components/guest/lunaFormat'
import { useAsync } from '../../components/guest/useAsync'
import { Icon } from '../../components/common/Icon'
import { orderService } from '../../services/orderService'
import { returnService } from '../../services/returnService'
import { getErrorMessage } from '../../services/apiError'
import type { ComplaintReason } from '../../types/support'

const REASONS: { value: ComplaintReason; label: string; text: string }[] = [
  { value: 'NOT_AS_DESCRIBED', label: 'Sai mô tả / giao sai hàng', text: 'Khác đáng kể so với mô tả, sai model hoặc nhận nhầm sản phẩm.' },
  { value: 'DEFECTIVE', label: 'Hàng lỗi', text: 'Không hoạt động hoặc lỗi kỹ thuật.' },
  { value: 'DAMAGED', label: 'Hư hỏng khi vận chuyển', text: 'Hộp móp, nứt vỡ. Quay video lúc mở hàng để GHN xét bồi thường.' },
  { value: 'MISSING_PARTS', label: 'Thiếu hàng / phụ kiện', text: 'Thiếu sản phẩm, hộp, sổ hoặc phụ kiện đã cam kết.' },
]
const MIN_TEXT = 20

/**
 * Tạo yêu cầu trả hàng cho đơn Mua trên sàn (v0.8 mục 7.2): POST /buyer/complaints với order_id, product_id, quantity.
 * Trả một phần thì hoàn đúng phần trả; không có hoàn một phần mà vẫn giữ hàng.
 */
export function BuyerDirectReturnCreatePage() {
  const [params] = useSearchParams()
  const orderId = params.get('order') ?? ''
  const productId = params.get('product') ?? ''
  return (
    <BuyerLayout title="Yêu cầu trả hàng">
      <PageHeader trail={['Đơn Mua trên sàn', 'Trả hàng']} title="Yêu cầu trả hàng" text="Gửi trong 7 ngày kể từ khi giao thành công. Support xem xét, người bán có thể phản hồi trước khi quyết định." />
      <Form key={`${orderId}-${productId}`} orderId={orderId} productId={productId} />
    </BuyerLayout>
  )
}

function Form({ orderId, productId }: { orderId: string; productId: string }) {
  const navigate = useNavigate()
  const order = useAsync(() => orderService.get(orderId), orderId)
  const [pid, setPid] = useState(productId)
  const [qty, setQty] = useState<number | null>(null)
  const [reason, setReason] = useState<ComplaintReason | ''>('')
  const [text, setText] = useState('')
  const [seal, setSeal] = useState(true)
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (order.loading) return <div className="h-80 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  if (!order.data) {
    return (
      <EmptyBlock icon="search_off" title="Không tìm thấy đơn" text={order.error || 'Đơn không tồn tại hoặc không thuộc tài khoản của bạn.'}>
        <Link to="/buyer/don-mua-tren-san" className={btnPrimary}>Về đơn Mua trên sàn</Link>
      </EmptyBlock>
    )
  }
  const item = order.data.items.find((i) => i.product_id === pid) ?? order.data.items[0]
  const quantity = qty ?? item?.quantity ?? 1
  const valid = !!item && !!reason && text.trim().length >= MIN_TEXT && files.length > 0

  const submit = async () => {
    if (!valid || !item || busy) return
    setBusy(true)
    setError('')
    try {
      await returnService.createForOrder({ orderId, productId: item.product_id, quantity, reason: reason as ComplaintReason, statement: text.trim(), sealIntact: seal, evidence: files })
      navigate('/buyer/returns')
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid items-start gap-6 lg:grid-cols-12" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <div className="flex flex-col gap-5 lg:col-span-7">
        <section className="flex flex-col gap-3 rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
          <label htmlFor="ret-product" className="text-sm font-semibold text-luna-text">Sản phẩm trả</label>
          <select id="ret-product" value={item?.product_id ?? ''} onChange={(e) => { setPid(e.target.value); setQty(null) }}
            className="rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2.5 text-sm text-luna-input-ink outline-none focus:border-luna-primary">
            {order.data.items.map((i) => <option key={i.product_id} value={i.product_id}>{i.product_name} · {i.quantity} × {money(i.unit_price)}</option>)}
          </select>
          {item && item.quantity > 1 && (
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="text-luna-body">Số lượng trả</span>
              <select value={quantity} onChange={(e) => setQty(Number(e.target.value))} className="rounded-luna-sm border border-luna-line bg-luna-input px-3 py-1.5 text-sm text-luna-input-ink">
                {Array.from({ length: item.quantity }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
          {item && <p className="text-xs text-luna-body">Dự kiến hoàn <span className="luna-num font-semibold text-luna-text">{money(item.unit_price * quantity)}</span>{quantity === item.quantity && order.data.items.length === 1 ? ' và phí ship lượt đi' : ''} sau khi hàng về.</p>}
        </section>

        <fieldset className="flex flex-col gap-2 rounded-luna border border-luna-line bg-luna-elevated/50 p-5">
          <legend className="text-sm font-semibold text-luna-text">Lý do</legend>
          {REASONS.map((r) => (
            <label key={r.value} className={`flex cursor-pointer gap-3 rounded-luna-sm border p-3 ${reason === r.value ? 'border-luna-primary bg-luna-primary/5' : 'border-luna-line'}`}>
              <input type="radio" name="reason" checked={reason === r.value} onChange={() => setReason(r.value)} className="mt-1 size-4 accent-luna-primary" />
              <span><span className="block text-sm font-semibold text-luna-text">{r.label}</span><span className="block text-xs text-luna-body">{r.text}</span></span>
            </label>
          ))}
        </fieldset>
      </div>

      <aside className="flex flex-col gap-4 rounded-luna border border-luna-primary/30 bg-luna-elevated/60 p-5 lg:sticky lg:top-24 lg:col-span-5">
        <label htmlFor="ret-text" className="text-sm font-semibold text-luna-text">Mô tả vấn đề (ít nhất {MIN_TEXT} ký tự)</label>
        <textarea id="ret-text" rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000}
          className="rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-sm text-luna-input-ink outline-none focus:border-luna-primary" />
        <label className="flex items-center gap-2 text-sm text-luna-text"><input type="checkbox" checked={seal} onChange={(e) => setSeal(e.target.checked)} className="accent-luna-primary" />Niêm phong / hộp còn nguyên khi nhận</label>
        <label className="text-sm font-semibold text-luna-text">Ảnh hoặc video mở hàng (bắt buộc)
          <input type="file" multiple accept="image/*,video/*" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="mt-2 block w-full text-xs text-luna-body" />
        </label>
        {files.length > 0 && <p className="text-xs text-luna-body">{files.length} tệp đã chọn</p>}
        <Banner tone="info" icon="info">Được chấp nhận thì bạn có 7 ngày để gửi hàng; quá hạn yêu cầu tự đóng. Lý do hợp lệ: người bán chịu phí gửi trả; hư do vận chuyển: GHN chịu.</Banner>
        <button type="submit" disabled={!valid || busy} className={`${btnPrimary} w-full !py-3`}>
          {busy ? <Icon name="progress_activity" className="animate-spin text-lg" /> : <Icon name="send" className="text-lg" />}Gửi yêu cầu
        </button>
        <Link to={`/buyer/don-mua-tren-san/${encodeURIComponent(orderId)}`} className={`${btnGhost} w-full`}>Quay lại đơn</Link>
        {error && <p role="alert" className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/50 p-3 text-xs text-luna-danger">{error}</p>}
      </aside>
    </form>
  )
}
