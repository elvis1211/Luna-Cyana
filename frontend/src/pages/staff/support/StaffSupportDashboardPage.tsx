import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { ComplaintTable, SupportFooter } from '../../../components/staff/support/SupportPanels'
import { supportCard } from '../../../components/staff/support/supportStyles'
import { StaffDashboardHeader, StaffSectionHeading, StaffStat } from '../../../components/staff/common/StaffDashboardUi'
import { useNow } from '../../../hooks/useNow'
import { getErrorMessage } from '../../../services/apiError'
import { supportService } from '../../../services/supportService'
import type { SupportDashboard } from '../../../types/support'
import { pad2 } from '../../../utils/format'
import { STAFF_SUPPORT_PATHS } from '../../../utils/staffPaths'

/** Tự làm mới số liệu mỗi 60 giây */
const POLL_MS = 60_000

/** Dashboard của Staff nhóm SUPPORT (CSKH): khiếu nại trả hàng & hoàn tiền trong ca trực. */
export function StaffSupportDashboardPage() {
  const now = useNow(30_000)
  const [data, setData] = useState<SupportDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    supportService
      .getSupportDashboard()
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

  return (
    <div className="flex flex-col gap-8">
      <StaffDashboardHeader title="Bảng điều khiển" text="Tổng quan các yêu cầu khiếu nại trả hàng và hoàn tiền trong ca trực." />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>Không tải được dữ liệu khiếu nại. {error}</span>
          <button type="button" onClick={reload} className="font-semibold text-luna-danger underline underline-offset-4 hover:text-luna-text">
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Chỉ số khiếu nại" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi title="Khiếu nại mới" icon="inbox" value={kpis?.new_count} note="yêu cầu chờ tiếp nhận" tone="cyan" />
        <Kpi title="Đã chấp nhận, chờ hàng về" icon="local_shipping" value={kpis?.awaiting_return_count} note="kiện đang gửi về kho" />
        <Kpi title="Đã từ chối" icon="cancel" value={kpis?.rejected_count} note="không đủ điều kiện đổi trả" tone="coral" />
        <Kpi title="Hoàn tất hôm nay" icon="verified" value={kpis?.refunded_today_count} note="đã hoàn tất hoàn tiền" />
      </section>

      <section aria-labelledby="latest-title" className={`${supportCard} flex flex-col gap-6 p-5 sm:p-7`}>
        <StaffSectionHeading
          id="latest-title"
          title="Khiếu nại mới nhất"
          text="Hiển thị 6 yêu cầu vừa tiếp nhận gần đây nhất trong danh sách chờ."
          aside={
            <Link to={STAFF_SUPPORT_PATHS.complaints} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">
              Xem tất cả khiếu nại <Icon name="arrow_forward" className="text-base" />
            </Link>
          }
        />
        {!data ? (
          !error && <p className="text-sm text-luna-muted">Đang tải…</p>
        ) : data.latest.length === 0 ? (
          <p className="flex items-center gap-2 rounded-xl bg-luna-card/70 px-5 py-4 text-sm text-luna-body">
            <Icon name="task_alt" className="text-lg! text-luna-primary" /> Không còn khiếu nại nào chờ tiếp nhận.
          </p>
        ) : (
          <ComplaintTable items={data.latest} now={now} />
        )}
      </section>

      <SupportFooter />
    </div>
  )
}

function Kpi({
  title,
  icon,
  value,
  note,
  tone = 'plain',
}: {
  title: string
  icon: string
  value: number | undefined
  note: string
  tone?: 'cyan' | 'coral' | 'plain'
}) {
  return <StaffStat label={title} icon={icon} value={value == null ? undefined : pad2(value)} sub={note} tone={tone === 'coral' ? 'danger' : tone} />
}
