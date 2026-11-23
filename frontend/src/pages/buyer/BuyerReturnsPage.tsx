import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { PageHeader } from '../../components/buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../../components/buyer/buyerStyles'
import { EmptyBlock } from '../../components/guest/LunaUi'
import { Icon } from '../../components/common/Icon'
import { ComplaintCard } from '../../components/returns/ComplaintCard'
import { returnService } from '../../services/returnService'
import type { PartyComplaint } from '../../services/api/returnApi'
import { getErrorMessage } from '../../services/apiError'

const STEPS = [
  { icon: 'send', title: 'Gửi yêu cầu trong 7 ngày sau khi giao' },
  { icon: 'saved_search', title: 'Support xem xét, người bán phản hồi' },
  { icon: 'local_shipping', title: 'Gửi trả trong 7 ngày sau khi được chấp nhận' },
  { icon: 'account_balance', title: 'Hoàn tiền sau khi hàng về' },
]

/**
 * Yêu cầu trả hàng của Buyer (v0.8 mục 7.2): GET /buyer/complaints. Đơn đấu giá trả nguyên lô; đơn Mua trên sàn trả theo số lượng.
 * Được chấp nhận thì gửi hàng trong 7 ngày (quá hạn tự đóng). Hư do vận chuyển: người bán không chịu phí gửi trả, GHN bồi thường.
 */
export function BuyerReturnsPage() {
  return (
    <BuyerLayout title="Yêu cầu trả hàng">
      <Returns />
    </BuyerLayout>
  )
}

function Returns() {
  const [rows, setRows] = useState<PartyComplaint[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    returnService.myComplaints().then((r) => setRows(r.data)).catch((e) => setError(getErrorMessage(e)))
  }, [])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader trail={['Tài khoản người mua', 'Trả hàng']} title="Yêu cầu trả hàng" text="Theo dõi các yêu cầu trả hàng và hoàn tiền của bạn." />

      <ol className="grid gap-3 sm:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex items-center gap-3 rounded-luna-sm border border-luna-line bg-luna-surface/50 p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-luna-primary/15 text-luna-primary"><Icon name={s.icon} className="text-lg" /></span>
            <span className="text-xs text-luna-text"><span className="luna-num text-luna-body">{i + 1}. </span>{s.title}</span>
          </li>
        ))}
      </ol>

      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows && !error && <div className="h-40 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />}
      {rows && rows.length === 0 && (
        <EmptyBlock icon="assignment_return" title="Chưa có yêu cầu trả hàng nào" text="Mở chi tiết đơn đã giao để gửi yêu cầu trả hàng (trong 7 ngày kể từ khi giao thành công).">
          <Link to="/buyer/don-mua-tren-san" className={btnPrimary}>Đơn Mua trên sàn</Link>
          <Link to="/buyer/orders" className={btnGhost}>Đơn đấu giá</Link>
        </EmptyBlock>
      )}
      <div className="flex flex-col gap-4">
        {rows?.map((c) => (
          <ComplaintCard key={c.complaint_id} c={c} role="BUYER" onChanged={(next) => setRows((all) => all?.map((x) => (x.complaint_id === next.complaint_id ? next : x)) ?? null)} />
        ))}
      </div>
    </div>
  )
}
