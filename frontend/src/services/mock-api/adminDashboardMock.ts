// MOCK API — Admin Dashboard (dùng khi VITE_USE_MOCK_API=true). Toàn bộ là số liệu minh hoạ, có cả những
// số backend chưa ghi nhận (xem docs/admin-dashboard-roadmap.md) để xem trước giao diện đầy đủ.
// Giả định minh hoạ: phí sàn 8% trên giá búa (tỉ lệ thật chưa chốt, FR-ORD-07).
// Mọi con số được tính từ cùng một chuỗi theo ngày nên luôn khớp nhau giữa các khu vực.
import type {
  AdminDashboard,
  DashboardPeriod,
  Kpi,
  ShipmentStatus,
  TrackedShipment,
  TrendPoint,
} from '../../types/adminDashboard'
import { mockDelay } from './mockUtils'

interface Day {
  date: Date
  gmv: number
  commission: number
  shippingRevenue: number
  shippingCost: number
  processingFees: number
  orders: number
  returns: number
  payouts: number
}

const HISTORY_DAYS = 800
const COMMISSION_RATE = 0.08

/** Sinh số giả ngẫu nhiên cố định để số liệu không đổi giữa các lần tải */
function seededRandom(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildHistory(): Day[] {
  const random = seededRandom(2026)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days: Day[] = []
  for (let index = 0; index < HISTORY_DAYS; index += 1) {
    const age = HISTORY_DAYS - 1 - index
    const date = new Date(today)
    date.setDate(today.getDate() - age)
    const growth = Math.exp(-age * 0.0034)
    const weekly = 1 + 0.2 * Math.sin((index / 7) * Math.PI * 2)
    const gmv = 640_000_000 * growth * weekly * (0.78 + random() * 0.44)
    const shippingRevenue = gmv * (0.0105 + random() * 0.0025)
    const orders = Math.max(4, Math.round(gmv / 19_500_000))
    days.push({
      date,
      gmv,
      commission: gmv * COMMISSION_RATE,
      shippingRevenue,
      shippingCost: shippingRevenue * (0.82 + random() * 0.1),
      processingFees: gmv * (0.0098 + random() * 0.0018),
      orders,
      returns: orders * (0.018 + random() * 0.02),
      payouts: gmv * (0.84 + random() * 0.12),
    })
  }
  return days
}

const sum = (days: Day[], pick: (day: Day) => number) => days.reduce((total, day) => total + pick(day), 0)
const netRevenue = (days: Day[]) =>
  sum(days, (d) => d.commission + d.shippingRevenue - d.shippingCost - d.processingFees)
const takeRate = (days: Day[]) => netRevenue(days) / Math.max(1, sum(days, (d) => d.gmv))
const returnRate = (days: Day[]) => sum(days, (d) => d.returns) / Math.max(1, sum(days, (d) => d.orders))

function periodLength(period: DashboardPeriod, history: Day[]) {
  if (period === '7D') return 7
  if (period === '30D') return 30
  if (period === '90D') return 90
  const last = history[history.length - 1].date
  const yearStart = new Date(last.getFullYear(), 0, 1)
  return Math.round((last.getTime() - yearStart.getTime()) / 86_400_000) + 1
}

/** Chia thành các nhóm tính từ cuối để điểm cuối luôn là dữ liệu mới nhất */
function chunk(days: Day[], size: number) {
  const groups: Day[][] = []
  for (let end = days.length; end > 0; end -= size) groups.unshift(days.slice(Math.max(0, end - size), end))
  return groups
}

const bucketSize = (period: DashboardPeriod) => (period === '90D' ? 7 : period === 'YTD' ? 14 : 1)

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const bucketLabel = (group: Day[]) => dateFormat.format(group[group.length - 1].date)

function comparedTrend(current: Day[], previous: Day[], size: number, pick: (days: Day[]) => number): TrendPoint[] {
  const currentGroups = chunk(current, size)
  const previousGroups = chunk(previous, size)
  return currentGroups.map((group, index) => ({
    label: bucketLabel(group),
    current: pick(group),
    previous: pick(previousGroups[index] ?? group),
  }))
}

const TRACKED: Omit<TrackedShipment, 'id'>[] = [
  { tracking_code: 'GHN-LK4T92', lot: 'Lot 1042, steel chronograph', carrier: 'GHN Express', status: 'In transit', destination: 'Hà Nội', days_late: 3 },
  { tracking_code: 'MAN-20418', lot: 'Lot 1037, diamond rivière', carrier: 'Manual shipping', status: 'Pending', destination: 'TP. Hồ Chí Minh', days_late: 2 },
  { tracking_code: 'GHN-LK3H71', lot: 'Lot 1029, lacquer box', carrier: 'GHN Standard', status: 'Failed', destination: 'Đà Nẵng', days_late: 1 },
  { tracking_code: 'GHN-LK5B08', lot: 'Lot 1051, leather briefcase', carrier: 'GHN Standard', status: 'In transit', destination: 'Cần Thơ', days_late: 0 },
  { tracking_code: 'MAN-20422', lot: 'Lot 1048, dress watch', carrier: 'Manual shipping', status: 'In transit', destination: 'Hải Phòng', days_late: 0 },
  { tracking_code: 'GHN-LK5C33', lot: 'Lot 1054, silver tea set', carrier: 'GHN Express', status: 'Pending', destination: 'Huế', days_late: 0 },
  { tracking_code: 'GHN-LK2R56', lot: 'Lot 1019, vintage camera', carrier: 'GHN Standard', status: 'Delivered', destination: 'Nha Trang', days_late: 0 },
  { tracking_code: 'MAN-20397', lot: 'Lot 1011, signed folio', carrier: 'Manual shipping', status: 'Delivered', destination: 'Hà Nội', days_late: 0 },
]

function buildDashboard(period: DashboardPeriod): AdminDashboard {
  const history = buildHistory()
  const length = periodLength(period, history)
  const current = history.slice(-length)
  const previous = history.slice(-length * 2, -length)
  const size = bucketSize(period)
  const trend = (pick: (days: Day[]) => number) => comparedTrend(current, previous, size, pick)
  const window = length / 30
  const orders = sum(current, (d) => d.orders)
  const gmv = sum(current, (d) => d.gmv)

  const kpis: Kpi[] = [
    {
      id: 'gmv',
      label: 'Gross merchandise value',
      definition: 'Hammer value of every paid order.',
      unit: 'vnd',
      value: gmv,
      previous: sum(previous, (d) => d.gmv),
      up_is_good: true,
      trend: trend((days) => sum(days, (d) => d.gmv)),
    },
    {
      id: 'net_revenue',
      label: 'Net platform revenue',
      definition: 'Commission plus shipping margin, less payment processing fees.',
      unit: 'vnd',
      value: netRevenue(current),
      previous: netRevenue(previous),
      up_is_good: true,
      trend: trend(netRevenue),
    },
    {
      id: 'take_rate',
      label: 'Effective take rate',
      definition: 'Net platform revenue as a share of GMV.',
      unit: 'percent',
      value: takeRate(current),
      previous: takeRate(previous),
      up_is_good: true,
      trend: trend(takeRate),
    },
    {
      id: 'shipping_revenue',
      label: 'Shipping revenue',
      definition: 'Delivery fees charged to buyers.',
      unit: 'vnd',
      value: sum(current, (d) => d.shippingRevenue),
      previous: sum(previous, (d) => d.shippingRevenue),
      up_is_good: true,
      trend: trend((days) => sum(days, (d) => d.shippingRevenue)),
    },
    {
      id: 'return_rate',
      label: 'Return rate',
      definition: 'Returned orders as a share of all orders.',
      unit: 'percent',
      value: returnRate(current),
      previous: returnRate(previous),
      up_is_good: false,
      trend: trend(returnRate),
    },
    {
      id: 'processing_fees',
      label: 'Payment processing fees',
      definition: 'VNPay and wallet costs paid by the platform.',
      unit: 'vnd',
      value: sum(current, (d) => d.processingFees),
      previous: sum(previous, (d) => d.processingFees),
      up_is_good: false,
      trend: trend((days) => sum(days, (d) => d.processingFees)),
    },
  ]

  const cashFlow = chunk(current, size).map((group) => ({
    label: bucketLabel(group),
    inflow: sum(group, (d) => d.gmv + d.shippingRevenue),
    outflow: sum(group, (d) => d.payouts + d.shippingCost + d.processingFees),
  }))

  const paidOut = gmv * 0.71
  const shipments = Math.round(orders * 0.97)
  const processing = sum(current, (d) => d.processingFees)

  return {
    period,
    comparison_label: period === 'YTD' ? 'prior period' : `previous ${length} days`,
    kpis,
    cash_flow: cashFlow,
    net_cash: cashFlow.reduce((total, point) => total + point.inflow - point.outflow, 0),
    escrow: {
      total: 4_860_000_000,
      orders: 312,
      segments: [
        { name: 'Awaiting delivery', value: 2_240_000_000, orders: 148 },
        { name: '7-day confirmation window', value: 1_510_000_000, orders: 96 },
        { name: 'Ready to release', value: 820_000_000, orders: 53 },
        { name: 'Disputed', value: 290_000_000, orders: 15 },
      ],
    },
    settlements: {
      rows: [
        { status: 'Paid out', orders: Math.round(orders * 0.7), value: paidOut },
        { status: 'Scheduled', orders: Math.round(orders * 0.21), value: gmv * 0.2 },
        { status: 'On hold', orders: Math.round(orders * 0.05), value: gmv * 0.06 },
        { status: 'Failed', orders: Math.max(1, Math.round(orders * 0.01)), value: gmv * 0.009 },
      ],
      average_days_to_payout: 8.4,
      previous_average_days: 9.1,
    },
    payment_methods: [
      { method: 'VNPay', transactions: Math.round(orders * 0.66), volume: gmv * 0.72, success_rate: 0.964, fees: processing * 0.93 },
      { method: 'Nexus wallet', transactions: Math.round(orders * 0.34), volume: gmv * 0.28, success_rate: 0.997, fees: processing * 0.07 },
    ],
    shipping_economics: chunk(current, Math.max(size, period === '30D' ? 3 : 1)).map((group) => {
      const groupOrders = Math.max(1, sum(group, (d) => d.orders))
      return {
        label: bucketLabel(group),
        revenue_per_order: sum(group, (d) => d.shippingRevenue) / groupOrders,
        cost_per_order: sum(group, (d) => d.shippingCost) / groupOrders,
      }
    }),
    shipping_margin: sum(current, (d) => d.shippingRevenue - d.shippingCost),
    shipment_status: {
      Pending: Math.round(shipments * 0.14),
      'In transit': Math.round(shipments * 0.27),
      Delivered: Math.round(shipments * 0.56),
      Failed: Math.round(shipments * 0.03),
    } satisfies Record<ShipmentStatus, number>,
    tracked_shipments: TRACKED.map((shipment) => ({ ...shipment, id: shipment.tracking_code ?? shipment.lot ?? '' })),
    carriers: [
      { carrier: 'GHN Standard', shipments: Math.round(shipments * 0.49), on_time_rate: 0.942, average_days: 3.1, average_cost: 58_400, failed: Math.round(shipments * 0.013) },
      { carrier: 'GHN Express', shipments: Math.round(shipments * 0.24), on_time_rate: 0.968, average_days: 1.8, average_cost: 92_700, failed: Math.round(shipments * 0.004) },
      { carrier: 'Manual shipping', shipments: Math.round(shipments * 0.27), on_time_rate: 0.879, average_days: 4.6, average_cost: 310_000, failed: Math.round(shipments * 0.013) },
    ],
    auctions: {
      live: 86,
      closed: Math.round(orders * 1.32),
      sell_through_rate: 0.758,
      previous_sell_through_rate: 0.731,
      average_bids: 14.2,
    },
    users: {
      new_buyers: Math.round(142 * window),
      new_sellers: Math.round(23 * window),
      active_bidders: Math.round(610 * Math.sqrt(window)),
      previous_active_bidders: Math.round(574 * Math.sqrt(window)),
    },
  }
}

export const getAdminDashboard = async (period: DashboardPeriod) => {
  await mockDelay()
  return buildDashboard(period)
}
