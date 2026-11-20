import { useState } from 'react'
import type { Kpi, KpiId } from '../../types/adminDashboard'
import { formatRate, formatVndCompact } from '../../utils/format'
import { Icon } from '../common/Icon'
import { Lantern } from '../common/Lantern'
import { TrendChart } from './TrendChart'
import { CHART_COLORS, PREVIOUS_LINE, formatKpiValue } from './dashboardTokens'

function changeOf(value: number, previous: number, unit: Kpi['unit']) {
  if (unit === 'percent') {
    const points = (value - previous) * 100
    return { rising: points >= 0, text: `${formatRate(Math.abs(points) / 100, 1).replace('%', '')} pt` }
  }
  // Kỳ trước bằng 0 thì không có phần trăm thay đổi có nghĩa
  if (previous === 0) return { rising: value >= 0, text: value > 0 ? 'New' : 'Không đổi' }
  const change = (value - previous) / previous
  return { rising: change >= 0, text: formatRate(Math.abs(change), 1) }
}

function KpiPlate({ kpi, lit, onSelect, comparison }: { kpi: Kpi; lit: boolean; onSelect: () => void; comparison: string }) {
  if (kpi.value === null) {
    return (
      <div className="nx-plate flex min-w-0 flex-col px-4 py-3.5 text-left">
        <span className="min-h-9 text-xs font-medium leading-tight text-luna-body">{kpi.label}</span>
        <span className="mt-1 font-display text-lg leading-tight text-luna-muted">Chưa ghi nhận</span>
      </div>
    )
  }
  const { rising, text } = changeOf(kpi.value, kpi.previous ?? 0, kpi.unit)
  const good = rising === kpi.up_is_good
  return (
    <button
      type="button"
      aria-pressed={lit}
      onClick={onSelect}
      className={`nx-plate flex min-w-0 flex-col px-4 py-3.5 text-left transition-transform duration-150 hover:-translate-y-0.5 ${lit ? 'nx-plate-lit' : ''}`}
    >
      <span className="flex min-h-9 items-start justify-between gap-2 text-xs font-medium leading-tight text-luna-body">
        {kpi.label}
        {lit && <Lantern lit className="nx-lantern-glow h-6 w-4 shrink-0 text-luna-primary" />}
      </span>
      <span className="mt-1 whitespace-nowrap font-display text-2xl font-semibold leading-tight text-luna-text">
        {formatKpiValue(kpi.unit, kpi.value)}
      </span>
      <span className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-luna-muted">
        <span className={`inline-flex items-center font-semibold tabular-nums ${good ? 'text-luna-success' : 'text-luna-danger'}`}>
          <Icon name={rising ? 'arrow_upward' : 'arrow_downward'} className="text-sm" />
          {text}
        </span>
        <span>vs {comparison}</span>
      </span>
    </button>
  )
}

/** Sáu KPI; chọn một ô thì đèn lồng sáng và biểu đồ bên dưới đổi theo KPI đó. */
export function KpiBand({ kpis, comparison }: { kpis: Kpi[]; comparison: string }) {
  const [selectedId, setSelectedId] = useState<KpiId>('gmv')
  const selected = kpis.find((kpi) => kpi.id === selectedId) ?? kpis[0]
  const format = (value: number) => formatKpiValue(selected.unit, value)
  return (
    <section aria-label="Chỉ số chính" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 min-[1500px]:grid-cols-6">
        {kpis.map((kpi) => (
          <KpiPlate key={kpi.id} kpi={kpi} lit={kpi.id === selected.id} comparison={comparison} onSelect={() => setSelectedId(kpi.id)} />
        ))}
      </div>
      <div className="rounded-lg bg-luna-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="nx-title font-display text-lg font-semibold text-luna-text">{selected.label}</h2>
          <p className="text-xs text-luna-muted">{selected.definition}</p>
        </div>
        <TrendChart
          title={`${selected.label}, this period compared with the ${comparison}`}
          labels={selected.trend.map((point) => point.label)}
          series={[
            { name: 'Kỳ này', color: CHART_COLORS.gold, values: selected.trend.map((point) => point.current) },
            { name: `So với ${comparison}`, color: PREVIOUS_LINE, values: selected.trend.map((point) => point.previous) },
          ]}
          format={selected.unit === 'vnd' ? formatVndCompact : format}
          height={190}
        />
      </div>
    </section>
  )
}
