import { useState } from 'react'
import type { AdminDashboard, CarrierRow, ShipmentStatus } from '../../types/adminDashboard'
import { formatCount, formatRate, formatVnd, formatVndCompact } from '../../utils/format'
import { Icon } from '../common/Icon'
import { TrendChart } from './TrendChart'
import { CHART_COLORS, cellClass, formatPerOrder, headCellClass, rowClass, tableClass } from './dashboardTokens'
import { NotTracked, Panel, SectionHeading } from './dashboardUi'

const STATUS_COLORS: Record<ShipmentStatus, string> = {
  Pending: CHART_COLORS.blue,
  'In transit': CHART_COLORS.gold,
  Delivered: CHART_COLORS.teal,
  Failed: CHART_COLORS.rust,
}
const STATUSES = Object.keys(STATUS_COLORS) as ShipmentStatus[]

type CarrierSort = 'carrier' | 'shipments' | 'on_time_rate' | 'average_days' | 'average_cost' | 'failed'

const CARRIER_COLUMNS: { key: CarrierSort; label: string; render: (row: CarrierRow) => string }[] = [
  { key: 'shipments', label: 'Shipments', render: (row) => formatCount(row.shipments) },
  { key: 'on_time_rate', label: 'On time', render: (row) => formatRate(row.on_time_rate) },
  { key: 'average_days', label: 'Avg. days', render: (row) => row.average_days.toLocaleString('vi-VN') },
  { key: 'average_cost', label: 'Avg. cost', render: (row) => formatVnd(row.average_cost) },
  { key: 'failed', label: 'Failed', render: (row) => formatCount(row.failed) },
]

function CarrierTable({ rows }: { rows: CarrierRow[] }) {
  const [sort, setSort] = useState<{ key: CarrierSort; descending: boolean }>({ key: 'shipments', descending: true })
  const sorted = [...rows].sort((a, b) => {
    const order = sort.key === 'carrier' ? a.carrier.localeCompare(b.carrier) : a[sort.key] - b[sort.key]
    return sort.descending ? -order : order
  })
  const header = (key: CarrierSort, label: string, align: string) => (
    <th key={key} scope="col" className={`${headCellClass} ${align}`} aria-sort={sort.key === key ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
      <button
        type="button"
        onClick={() => setSort((current) => ({ key, descending: current.key === key ? !current.descending : true }))}
        className="inline-flex items-center gap-0.5 hover:text-stone-100"
      >
        {label}
        {sort.key === key && <Icon name={sort.descending ? 'arrow_downward' : 'arrow_upward'} className="text-xs" />}
      </button>
    </th>
  )
  return (
    <div className="overflow-x-auto">
      <table className={tableClass}>
        <caption className="sr-only">Carrier performance. Select a column heading to sort.</caption>
        <thead>
          <tr>
            {header('carrier', 'Carrier', '')}
            {CARRIER_COLUMNS.map((column) => header(column.key, column.label, 'text-right'))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.carrier} className={rowClass}>
              <th scope="row" className={`${cellClass} font-normal`}>{row.carrier}</th>
              {CARRIER_COLUMNS.map((column) => <td key={column.key} className={`${cellClass} text-right`}>{column.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ShipmentTracking({ data }: { data: AdminDashboard }) {
  const [filter, setFilter] = useState<ShipmentStatus | null>(null)
  const total = STATUSES.reduce((sum, status) => sum + data.shipment_status[status], 0) || 1
  const rows = data.tracked_shipments.filter((shipment) => !filter || shipment.status === filter)
  return (
    <Panel title="Shipment status" aside="Select a status to filter the list">
      <div aria-hidden className="mb-2 flex h-2 gap-0.5">
        {STATUSES.map((status) => (
          <span key={status} className="rounded-full" style={{ width: `${(data.shipment_status[status] / total) * 100}%`, background: STATUS_COLORS[status] }} />
        ))}
      </div>
      <div role="group" aria-label="Filter shipments by status" className="mb-2 grid grid-cols-2 gap-1 sm:grid-cols-4">
        {STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={filter === status}
            onClick={() => setFilter((current) => (current === status ? null : status))}
            className={`rounded-sm border px-2 py-1.5 text-left transition-colors ${
              filter === status ? 'border-amber-400 bg-amber-300/10' : 'border-transparent hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-1.5 text-xs text-stone-300">
              <span className="size-2 rounded-xs" style={{ background: STATUS_COLORS[status] }} />
              {status}
            </span>
            <span className="font-display text-lg font-semibold text-stone-100">{formatCount(data.shipment_status[status])}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-stone-700/50 py-4 text-xs text-stone-400">
          {filter ? `No recent shipments are ${filter.toLowerCase()}. Clear the filter to see the full list.` : 'No shipments in this period.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <caption className="sr-only">Tracked shipments</caption>
            <thead>
              <tr>
                <th scope="col" className={headCellClass}>Shipment</th>
                <th scope="col" className={headCellClass}>Carrier</th>
                <th scope="col" className={headCellClass}>Destination</th>
                <th scope="col" className={`${headCellClass} text-right`}>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((shipment) => (
                <tr key={shipment.id} className={rowClass}>
                  <th scope="row" className={`${cellClass} font-normal`}>
                    <span className="block text-stone-100">{shipment.tracking_code ?? 'Awaiting tracking code'}</span>
                    <span className="block text-stone-400">{shipment.lot}</span>
                  </th>
                  <td className={cellClass}>{shipment.carrier ?? '—'}</td>
                  <td className={cellClass}>{shipment.destination ?? '—'}</td>
                  <td className={`${cellClass} text-right`}>
                    {shipment.status}
                    {shipment.days_late > 0 && <span className="nx-tag nx-tag-rust ml-2">{shipment.days_late}d late</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export function DeliveryColumn({ data }: { data: AdminDashboard }) {
  const { shipping_economics: economics, carriers } = data
  return (
    <div>
      <SectionHeading>Delivery</SectionHeading>
      <div className="flex flex-col gap-3">
        {economics ? (
          <Panel
            title="Shipping cost per order"
            aside={<>Margin <span className="font-semibold text-stone-100">{formatVndCompact(data.shipping_margin ?? 0)}</span></>}
          >
            <TrendChart
              title="Shipping fee charged and carrier cost, per order"
              labels={economics.map((point) => point.label)}
              series={[
                { name: 'Charged to buyer', color: CHART_COLORS.gold, values: economics.map((point) => point.revenue_per_order) },
                { name: 'Carrier cost', color: CHART_COLORS.blue, values: economics.map((point) => point.cost_per_order) },
              ]}
              format={formatPerOrder}
              height={170}
            />
          </Panel>
        ) : (
          <NotTracked title="Shipping cost per order" reason="Nexus stores the fee quoted to the buyer, but not what the carrier actually charges." />
        )}
        <ShipmentTracking data={data} />
        {carriers ? (
          <Panel title="Carrier performance">
            <CarrierTable rows={carriers} />
          </Panel>
        ) : (
          <NotTracked title="Carrier performance" reason="Delivery status is not synced back from carriers yet, so on-time and failure rates cannot be measured." />
        )}
      </div>
    </div>
  )
}
