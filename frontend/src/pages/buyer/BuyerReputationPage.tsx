import { BuyerLayout } from '../../components/buyer/BuyerLayout'
import { Banner, PageHeader } from '../../components/buyer/BuyerUi'
import { ReputationLedger } from '../../components/reputation/ReputationLedger'

/** Quy tắc điểm uy tín người mua (v0.8 mục 8.3) */
const RULES: [string, string][] = [
  ['+2', 'Mỗi đơn giao thành công, qua 7 ngày không trả hàng (tối đa 10 điểm mỗi ngày, không vượt 100).'],
  ['−10', 'Từ chối nhận hàng COD (phí ship hoàn thành khoản nợ trừ vào lần thanh toán sau).'],
  ['−20', 'Thắng phiên đấu giá nhưng không thanh toán trong 24 giờ (mất 100% cọc).'],
]

/** Điểm uy tín người mua (v0.8 mục 8): điểm, cấp độ, sổ điểm và khiếu nại trong 7 ngày */
export function BuyerReputationPage() {
  return (
    <BuyerLayout title="Điểm uy tín">
      <PageHeader trail={['Tài khoản', 'Điểm uy tín']} title="Điểm uy tín người mua" text="Khởi điểm 100. Dưới 50 bị hạn chế đặt giá và Mua ngay; dưới 20 tài khoản bị khoá, Admin mở khoá." />
      <Banner tone="info" icon="info" title="Cộng và trừ điểm">
        <ul className="mt-1 flex flex-col gap-1">
          {RULES.map(([d, t]) => <li key={d}><b className="luna-num">{d}</b> · {t}</li>)}
        </ul>
      </Banner>
      <ReputationLedger role="BUYER" />
    </BuyerLayout>
  )
}
