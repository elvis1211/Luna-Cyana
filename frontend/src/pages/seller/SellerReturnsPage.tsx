import { useEffect, useState } from 'react'
import { SellerLayout } from '../../components/seller/SellerLayout'
import { PageHeader } from '../../components/buyer/BuyerUi'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { ComplaintCard } from '../../components/returns/ComplaintCard'
import { returnService } from '../../services/returnService'
import type { PartyComplaint } from '../../services/api/returnApi'
import { getErrorMessage } from '../../services/apiError'

const TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'NEW', label: 'Cần phản hồi' },
  { key: 'AWAITING_RETURN', label: 'Chờ hàng về' },
  { key: 'REFUNDED', label: 'Đã hoàn tiền' },
  { key: 'REJECTED', label: 'Bị từ chối' },
  { key: 'CLOSED', label: 'Tự đóng' },
]

/**
 * Trả hàng của Seller (v0.8 mục 7.2-7.3): phản hồi trước khi Support quyết định; hàng Mua trên sàn trả về Seller nên Seller xác nhận
 * đã nhận. Phí gửi trả Seller chịu khi lý do hợp lệ (trừ vào tiền giải ngân); hư do vận chuyển thì GHN chịu, bồi thường về ví Seller.
 */
export function SellerReturnsPage() {
  const [status, setStatus] = useState('')
  const [rows, setRows] = useState<PartyComplaint[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    returnService.sellerComplaints(status || undefined)
      .then((r) => { if (alive) { setRows(r.data); setError('') } })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [status])

  return (
    <SellerLayout title="Trả hàng">
      <PageHeader trail={['Bán hàng', 'Trả hàng']} title="Yêu cầu trả hàng" text="Phản hồi kèm ảnh đóng gói giúp Support phân loại đúng: hư do vận chuyển thì GHN chịu, bạn không mất phí gửi trả." />
      <div role="tablist" aria-label="Lọc theo trạng thái" className="flex gap-2 overflow-x-auto">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={status === t.key} onClick={() => { setStatus(t.key); setRows(null) }}
            className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-semibold ${status === t.key ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body hover:text-luna-text'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows && !error && <div className="h-40 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />}
      {rows && rows.length === 0 && <EmptyBlock icon="assignment_return" title="Không có yêu cầu trả hàng" text="Khi người mua gửi yêu cầu trả hàng cho sản phẩm của bạn, yêu cầu sẽ hiện ở đây." />}
      <div className="flex flex-col gap-4">
        {rows?.map((c) => (
          <ComplaintCard key={c.complaint_id} c={c} role="SELLER" onChanged={(next) => setRows((all) => all?.map((x) => (x.complaint_id === next.complaint_id ? next : x)) ?? null)} />
        ))}
      </div>
    </SellerLayout>
  )
}
