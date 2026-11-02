export type DashboardPeriod = '7D' | '30D' | '90D' | 'YTD'

export type KpiId = 'gmv' | 'net_revenue' | 'take_rate' | 'shipping_revenue' | 'return_rate' | 'processing_fees'

/** vnd: số tiền; percent: tỉ lệ dạng 0.069 = 6,9% */
export type KpiUnit = 'vnd' | 'percent'

export interface TrendPoint {
  label: string
  current: number
  previous: number
}

export interface Kpi {
  id: KpiId
  label: string
  definition: string
  unit: KpiUnit
  /** null: Nexus chưa ghi nhận số này; 0 là đã đo và bằng không */
  value: number | null
  previous: number | null
  /** Chiều tăng có phải là tin tốt không; quyết định màu của mức thay đổi */
  up_is_good: boolean
  trend: TrendPoint[]
}

export interface CashFlowPoint {
  label: string
  inflow: number
  outflow: number
}

export interface ShippingEconomicsPoint {
  label: string
  revenue_per_order: number
  cost_per_order: number
}

export interface BarSegment {
  name: string
  value: number
  /** Số đơn của phần này */
  orders: number
}

export interface SettlementRow {
  status: 'Paid out' | 'Scheduled' | 'On hold' | 'Failed'
  orders: number
  value: number
}

export interface PaymentMethodRow {
  method: string
  transactions: number
  volume: number
  /** null: chưa có giao dịch nào có kết quả trong kỳ */
  success_rate: number | null
  fees: number | null
}

export interface CarrierRow {
  carrier: string
  shipments: number
  on_time_rate: number
  average_days: number
  average_cost: number
  failed: number
}

export type ShipmentStatus = 'Pending' | 'In transit' | 'Delivered' | 'Failed'

export interface TrackedShipment {
  id: string
  /** null: hãng vận chuyển chưa cấp mã vận đơn */
  tracking_code: string | null
  lot: string | null
  carrier: string | null
  status: ShipmentStatus
  destination: string | null
  /** Trễ hẹn bao nhiêu ngày; 0 là đúng hẹn */
  days_late: number
}

export interface AdminDashboard {
  period: DashboardPeriod
  comparison_label: string
  kpis: Kpi[]
  // Các khu vực có thể null: Nexus chưa ghi nhận dữ liệu, giao diện hiện "Not tracked yet"
  cash_flow: CashFlowPoint[] | null
  net_cash: number | null
  escrow: { total: number; orders: number; segments: BarSegment[] } | null
  settlements: {
    rows: SettlementRow[]
    average_days_to_payout: number
    previous_average_days: number
  } | null
  payment_methods: PaymentMethodRow[]
  shipping_economics: ShippingEconomicsPoint[] | null
  shipping_margin: number | null
  shipment_status: Record<ShipmentStatus, number>
  tracked_shipments: TrackedShipment[]
  carriers: CarrierRow[] | null
  /** Các tỉ lệ null khi kỳ đó chưa có phiên nào chốt */
  auctions: {
    live: number
    closed: number
    sell_through_rate: number | null
    average_bids: number | null
    previous_sell_through_rate: number | null
  }
  /** new_buyers: có bid đầu tiên trong kỳ; new_sellers: có phiên đầu tiên trong kỳ */
  users: { new_buyers: number; new_sellers: number; active_bidders: number; previous_active_bidders: number }
}
