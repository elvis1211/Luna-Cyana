import type { KpiUnit } from '../../types/adminDashboard'
import { formatRate, formatVnd, formatVndCompact } from '../../utils/format'

/** Màu biểu đồ lấy từ luna-palette.css: primary, body, danger, success */
export const CHART_COLORS = { gold: '#74dce5', blue: '#c5d4dd', rust: '#ff6c6c', teal: '#5fd3a0' }
export const PREVIOUS_LINE = '#8ea2af'

export const formatKpiValue = (unit: KpiUnit, value: number) =>
  unit === 'percent' ? formatRate(value) : formatVndCompact(value)

/** Số tiền nhỏ, ví dụ phí trên mỗi đơn */
export const formatPerOrder = (value: number) => formatVnd(Math.round(value))

export const tableClass = 'w-full min-w-max text-left text-xs tabular-nums'
export const headCellClass = 'py-1.5 pr-3 font-normal text-luna-muted last:pr-0'
export const rowClass = 'border-t border-luna-line/50 text-luna-text'
export const cellClass = 'py-2 pr-3 last:pr-0'
