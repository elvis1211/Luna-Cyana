import type { KpiUnit } from '../../types/adminDashboard'
import { formatRate, formatVnd, formatVndCompact } from '../../utils/format'

/** Bảng màu biểu đồ đã kiểm tra mù màu trên nền navy; vàng cổ được giữ theo thương hiệu. */
export const CHART_COLORS = { gold: '#cf8f1f', blue: '#5b86d8', rust: '#c0563a', teal: '#2fa08f' }
export const PREVIOUS_LINE = '#8f8674'

export const formatKpiValue = (unit: KpiUnit, value: number) =>
  unit === 'percent' ? formatRate(value) : formatVndCompact(value)

/** Số tiền nhỏ, ví dụ phí trên mỗi đơn */
export const formatPerOrder = (value: number) => formatVnd(Math.round(value))

export const tableClass = 'w-full min-w-max text-left text-xs tabular-nums'
export const headCellClass = 'py-1.5 pr-3 font-normal text-stone-400 last:pr-0'
export const rowClass = 'border-t border-stone-700/50 text-stone-200'
export const cellClass = 'py-2 pr-3 last:pr-0'
