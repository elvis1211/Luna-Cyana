import { useCallback, useEffect, useState } from 'react'
import { CodPanel, FinanceFooter, FinanceKpi, PayoutTable } from '../../../components/staff/finance/FinancePanels'
import { financeCard } from '../../../components/staff/finance/financeStyles'
import { StaffDashboardHeader, StaffSectionHeading } from '../../../components/staff/common/StaffDashboardUi'
import { getErrorMessage } from '../../../services/apiError'
import { financeService } from '../../../services/financeService'
import type { FinanceDashboard } from '../../../types/finance'
import { formatCount, pad2 } from '../../../utils/format'

/** Tự làm mới số liệu mỗi 60 giây */
const POLL_MS = 60_000

/** Dashboard của Staff nhóm FINANCE: dòng tiền giải ngân, đối soát COD và các khoản cần xử lý trong ngày. */
export function StaffFinanceDashboardPage() {
  const [data, setData] = useState<FinanceDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    financeService
      .getFinanceDashboard()
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  useEffect(() => {
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [reload])

  const kpis = data?.kpis
  const priority = data?.priority_payouts

  return (
    <div className="flex flex-col gap-8">
      <StaffDashboardHeader title="Bảng điều khiển" text="Tổng quan dòng tiền giải ngân, đối soát COD và các khoản cần xử lý trong ngày." />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu tài chính. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Chỉ số tài chính" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <FinanceKpi
          title="Chờ duyệt giải ngân"
          tag={kpis && `${formatCount(kpis.pending_payout_count)} khoản`}
          value={kpis?.pending_payout_amount}
          tone="cyan"
        />
        <FinanceKpi title="Đang giữ do khiếu nại" tag={kpis && `${pad2(kpis.held_count)} khoản`} value={kpis?.held_amount} tone="coral" />
        <FinanceKpi
          title="COD chờ đối soát"
          tag={kpis && `${formatCount(kpis.cod_pending_orders)} đơn`}
          value={kpis?.cod_pending_amount}
          tone="plain"
        />
        <FinanceKpi title="Đã giải ngân trong tháng" icon="account_balance_wallet" value={kpis?.released_month_amount} tone="cyan" />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="priority-title" className={`${financeCard} flex min-w-0 flex-col gap-6 p-6 sm:p-8`}>
          <StaffSectionHeading
            id="priority-title"
            title="Khoản cần xử lý"
            text="Các khoản giải ngân gần nhất cần đề xuất hoặc phê duyệt."
            count={priority && <>{priority.length} giao dịch ưu tiên</>}
          />
          <PayoutTable items={priority} />
        </section>

        <CodPanel batches={data?.cod_batches} />
      </div>

      <FinanceFooter />

    </div>
  )
}
