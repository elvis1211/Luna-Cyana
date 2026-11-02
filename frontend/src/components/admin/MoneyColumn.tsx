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
      <SectionHeading>Money</SectionHeading>
      <div className="flex flex-col gap-3">
        {cashFlow ? (
          <Panel
            title="Cash flow"
            aside={<>Net <span className="font-semibold text-stone-100">{formatVndCompact(data.net_cash ?? 0)}</span></>}
          >
            <TrendChart
              title="Cash in from buyers and cash out to sellers, carriers and payment providers"
              labels={cashFlow.map((point) => point.label)}
              series={[
                { name: 'Cash in', color: CHART_COLORS.gold, values: cashFlow.map((point) => point.inflow) },
                { name: 'Cash out', color: CHART_COLORS.blue, values: cashFlow.map((point) => point.outflow) },
              ]}
              format={formatVndCompact}
              height={170}
            />
          </Panel>
        ) : (
          <NotTracked title="Cash flow" reason="Nexus records money coming in, but not payouts or carrier and gateway costs." />
        )}

        {escrow ? (
          <Panel title="Escrow balance" aside="Right now, across all periods">
            <p className="mb-3 flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-3xl font-semibold text-stone-100">{formatVndCompact(escrow.total)}</span>
              <span className="text-xs text-stone-400">buyer funds held on {formatCount(escrow.orders)} orders until completion</span>
            </p>
            <SegmentedBar
              label="Escrow balance by stage"
              segments={escrow.segments.map((segment, index) => ({
                name: segment.name,
                value: segment.value,
                color: ESCROW_COLORS[index],
                detail: formatVndCompact(segment.value),
              }))}
            />
          </Panel>
        ) : (
          <NotTracked title="Escrow balance" reason="Orders stop at paid for now, so there are no delivery or confirmation stages to hold funds against." />
        )}

        {settlements ? (
          <Panel
            title="Settlements"
            aside={
              <>
                Avg. payout in <span className="font-semibold text-stone-100">{settlements.average_days_to_payout.toLocaleString('vi-VN')} days</span>
                {' '}({faster ? 'faster than' : 'slower than'} {settlements.previous_average_days.toLocaleString('vi-VN')})
              </>
            }
          >
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <caption className="sr-only">Seller settlements by status</caption>
                <thead>
                  <tr>
                    <th scope="col" className={headCellClass}>Status</th>
                    <th scope="col" className={`${headCellClass} text-right`}>Orders</th>
                    <th scope="col" className={`${headCellClass} text-right`}>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {settlements.rows.map((row) => (
                    <tr key={row.status} className={rowClass}>
                      <th scope="row" className={`${cellClass} font-normal`}>
                        {row.status === 'Failed' ? <span className="nx-tag nx-tag-rust">Failed</span> : row.status}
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
          <NotTracked title="Settlements" reason="Sellers are not paid out through Nexus yet, and the commission rate is still undecided." />
        )}

        <Panel title="Payment operations">
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <caption className="sr-only">Payment volume, success rate and fees by method</caption>
              <thead>
                <tr>
                  <th scope="col" className={headCellClass}>Method</th>
                  <th scope="col" className={`${headCellClass} text-right`}>Volume</th>
                  <th scope="col" className={`${headCellClass} text-right`}>Success</th>
                  <th scope="col" className={`${headCellClass} text-right`}>Fees</th>
                </tr>
              </thead>
              <tbody>
                {data.payment_methods.map((row) => (
                  <tr key={row.method} className={rowClass}>
                    <th scope="row" className={`${cellClass} font-normal`}>{row.method}</th>
                    <td className={`${cellClass} text-right`}>{formatVndCompact(row.volume)}</td>
                    <td className={`${cellClass} text-right`}>{row.success_rate === null ? '—' : formatRate(row.success_rate)}</td>
                    <td className={`${cellClass} text-right`}>{row.fees === null ? 'Not tracked' : formatVndCompact(row.fees)}</td>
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
