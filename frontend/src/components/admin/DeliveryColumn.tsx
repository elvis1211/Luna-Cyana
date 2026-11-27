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
const STATUS_LABEL: Record<ShipmentStatus, string> = { Pending: 'Chờ lấy hàng', 'In transit': 'Đang giao', Delivered: 'Đã giao', Failed: 'Thất bại' }

type CarrierSort = 'carrier' | 'shipments' | 'on_time_rate' | 'average_days' | 'average_cost' | 'failed'

const CARRIER_COLUMNS: { key: CarrierSort; label: string; render: (row: CarrierRow) => string }[] = [
  { key: 'shipments', label: 'Vận đơn', render: (row) => formatCount(row.shipments) },
  { key: 'on_time_rate', label: 'Đúng hạn', render: (row) => formatRate(row.on_time_rate) },
  { key: 'average_days', label: 'Số ngày TB', render: (row) => row.average_days.toLocaleString('vi-VN') },
  { key: 'average_cost', label: 'Chi phí TB', render: (row) => formatVnd(row.average_cost) },
  { key: 'failed', label: 'Thất bại', render: (row) => formatCount(row.failed) },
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
        className="inline-flex items-center gap-0.5 hover:text-luna-text"
      >
        {label}
        {sort.key === key && <Icon name={sort.descending ? 'arrow_downward' : 'arrow_upward'} className="text-xs" />}
      </button>
    </th>
  )
  return (
    <div className="overflow-x-auto">
      <table className={tableClass}>
        <caption className="sr-only">Hiệu quả vận chuyển. Bấm tiêu đề cột để sắp xếp.</caption>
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
    <Panel title="Trạng thái vận đơn" aside="Select a status to filter the list">
      <div aria-hidden className="mb-2 flex h-2 gap-0.5">
        {STATUSES.map((status) => (
          <span key={status} className="rounded-full" style={{ width: `${(data.shipment_status[status] / total) * 100}%`, background: STATUS_COLORS[status] }} />
        ))}
      </div>
      <div role="group" aria-label="Lọc vận đơn theo trạng thái" className="mb-2 grid grid-cols-2 gap-1 sm:grid-cols-4">
        {STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={filter === status}
            onClick={() => setFilter((current) => (current === status ? null : status))}
            className={`rounded-sm border px-2 py-1.5 text-left transition-colors ${
              filter === status ? 'border-luna-primary-hover bg-luna-primary/10' : 'border-transparent hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-1.5 text-xs text-luna-body">
              <span className="size-2 rounded-xs" style={{ background: STATUS_COLORS[status] }} />
              {STATUS_LABEL[status]}
            </span>
            <span className="luna-num tracking-tight text-lg font-semibold text-luna-text">{formatCount(data.shipment_status[status])}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-luna-line/50 py-4 text-xs text-luna-muted">
          {filter ? `Không có vận đơn nào ở trạng thái này. Bỏ lọc để xem toàn bộ.` : 'Không có vận đơn trong kỳ này.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <caption className="sr-only">Vận đơn</caption>
            <thead>
              <tr>
                <th scope="col" className={headCellClass}>Vận đơn</th>
                <th scope="col" className={headCellClass}>Đơn vị vận chuyển</th>
                <th scope="col" className={headCellClass}>Nơi nhận</th>
                <th scope="col" className={`${headCellClass} text-right`}>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((shipment) => (
                <tr key={shipment.id} className={rowClass}>
                  <th scope="row" className={`${cellClass} font-normal`}>
                    <span className="block text-luna-text">{shipment.tracking_code ?? 'Chờ mã vận đơn'}</span>
                    <span className="block text-luna-muted">{shipment.lot}</span>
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
      <SectionHeading>Giao hàng</SectionHeading>
      <div className="flex flex-col gap-3">
        {economics ? (
          <Panel
            title="Chi phí vận chuyển mỗi đơn"
            aside={<>Chênh lệch <span className="font-semibold text-luna-text">{formatVndCompact(data.shipping_margin ?? 0)}</span></>}
          >
            <TrendChart
              title="Phí thu của người mua và chi phí thực tế, mỗi đơn"
              labels={economics.map((point) => point.label)}
              series={[
                { name: 'Thu của người mua', color: CHART_COLORS.gold, values: economics.map((point) => point.revenue_per_order) },
                { name: 'Chi phí vận chuyển', color: CHART_COLORS.blue, values: economics.map((point) => point.cost_per_order) },
              ]}
              format={formatPerOrder}
              height={170}
            />
          </Panel>
        ) : (
          <NotTracked title="Chi phí vận chuyển mỗi đơn" reason="Hệ thống lưu phí báo cho người mua nhưng chưa lưu chi phí thực tế của đơn vị vận chuyển." />
        )}
        <ShipmentTracking data={data} />
        {carriers ? (
          <Panel title="Hiệu quả vận chuyển">
            <CarrierTable rows={carriers} />
          </Panel>
        ) : (
          <NotTracked title="Hiệu quả vận chuyển" reason="Trạng thái giao hàng chưa đồng bộ từ GHN nên chưa đo được tỉ lệ đúng hạn và thất bại." />
        )}
      </div>
    </div>
  )
}
