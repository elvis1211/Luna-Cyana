import type { AdminDashboard } from '../../types/adminDashboard'
import { formatCount, formatRate, formatVndCompact } from '../../utils/format'
import { SegmentedBar } from './SegmentedBar'
import { TrendChart } from './TrendChart'
import { CHART_COLORS, cellClass, headCellClass, rowClass, tableClass } from './dashboardTokens'
import { NotTracked, Panel, SectionHeading } from './dashboardUi'

const ESCROW_COLORS = [CHART_COLORS.gold, CHART_COLORS.blue, CHART_COLORS.teal, CHART_COLORS.rust]

export function MoneyColumn({ data }: { data: AdminDashboard }) {
  const { settlements, escrow, cash_flow: cashFlow } = data
  const faster = settlements && settlements.average_days_to_payout <= settlements.previous_average_days
  return (
    <div>
      <SectionHeading>Dòng tiền</SectionHeading>
      <div className="flex flex-col gap-3">
        {cashFlow ? (
          <Panel
            title="Dòng tiền"
            aside={<>Ròng <span className="font-semibold text-luna-text">{formatVndCompact(data.net_cash ?? 0)}</span></>}
          >
            <TrendChart
              title="Tiền vào từ người mua và tiền ra cho người bán, vận chuyển, cổng thanh toán"
              labels={cashFlow.map((point) => point.label)}
              series={[
                { name: 'Tiền vào', color: CHART_COLORS.gold, values: cashFlow.map((point) => point.inflow) },
                { name: 'Tiền ra', color: CHART_COLORS.blue, values: cashFlow.map((point) => point.outflow) },
              ]}
              format={formatVndCompact}
              height={170}
            />
          </Panel>
        ) : (
          <NotTracked title="Dòng tiền" reason="Hệ thống ghi nhận tiền vào nhưng chưa ghi giải ngân và chi phí vận chuyển, cổng thanh toán." />
        )}

        {escrow ? (
          <Panel title="Tiền đang giữ" aside="Hiện tại, mọi kỳ">
            <p className="mb-3 flex flex-wrap items-baseline gap-x-2">
              <span className="luna-num tracking-tight text-3xl font-semibold text-luna-text">{formatVndCompact(escrow.total)}</span>
              <span className="text-xs text-luna-muted">tiền của người mua đang giữ trên {formatCount(escrow.orders)} đơn, giải ngân sau 7 ngày kể từ khi giao thành công</span>
            </p>
            <SegmentedBar
              label="Tiền đang giữ theo giai đoạn"
              segments={escrow.segments.map((segment, index) => ({
                name: segment.name,
                value: segment.value,
                color: ESCROW_COLORS[index],
                detail: formatVndCompact(segment.value),
              }))}
            />
          </Panel>
        ) : (
          <NotTracked title="Tiền đang giữ" reason="Đơn hàng hiện dừng ở bước đã thanh toán nên chưa có giai đoạn giữ tiền 7 ngày." />
        )}

        {settlements ? (
          <Panel
            title="Giải ngân"
            aside={
              <>
                Avg. payout in <span className="font-semibold text-luna-text">{settlements.average_days_to_payout.toLocaleString('vi-VN')} days</span>
                {' '}({faster ? 'faster than' : 'slower than'} {settlements.previous_average_days.toLocaleString('vi-VN')})
              </>
            }
          >
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <caption className="sr-only">Giải ngân cho người bán theo trạng thái</caption>
                <thead>
                  <tr>
                    <th scope="col" className={headCellClass}>Trạng thái</th>
                    <th scope="col" className={`${headCellClass} text-right`}>Đơn</th>
                    <th scope="col" className={`${headCellClass} text-right`}>Giá trị</th>
                  </tr>
                </thead>
                <tbody>
                  {settlements.rows.map((row) => (
                    <tr key={row.status} className={rowClass}>
                      <th scope="row" className={`${cellClass} font-normal`}>
                        {row.status === 'Failed' ? <span className="nx-tag nx-tag-rust">Thất bại</span> : row.status}
                      </th>
                      <td className={`${cellClass} text-right`}>{formatCount(row.orders)}</td>
                      <td className={`${cellClass} text-right`}>{formatVndCompact(row.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : (
          <NotTracked title="Giải ngân" reason="Chưa giải ngân cho người bán qua hệ thống; mức hoa hồng 6% vẫn là đề xuất." />
        )}

        <Panel title="Thanh toán">
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <caption className="sr-only">Số giao dịch, tỉ lệ thành công và phí theo phương thức</caption>
              <thead>
                <tr>
                  <th scope="col" className={headCellClass}>Phương thức</th>
                  <th scope="col" className={`${headCellClass} text-right`}>Số lượng</th>
                  <th scope="col" className={`${headCellClass} text-right`}>Thành công</th>
                  <th scope="col" className={`${headCellClass} text-right`}>Phí</th>
                </tr>
              </thead>
              <tbody>
                {data.payment_methods.map((row) => (
                  <tr key={row.method} className={rowClass}>
                    <th scope="row" className={`${cellClass} font-normal`}>{row.method}</th>
                    <td className={`${cellClass} text-right`}>{formatVndCompact(row.volume)}</td>
                    <td className={`${cellClass} text-right`}>{row.success_rate === null ? '—' : formatRate(row.success_rate)}</td>
                    <td className={`${cellClass} text-right`}>{row.fees === null ? 'Chưa ghi nhận' : formatVndCompact(row.fees)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  )
}
