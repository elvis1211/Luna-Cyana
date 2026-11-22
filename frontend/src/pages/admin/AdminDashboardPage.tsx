import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DeliveryColumn } from '../../components/admin/DeliveryColumn'
import { KpiBand } from '../../components/admin/KpiBand'
import { MoneyColumn } from '../../components/admin/MoneyColumn'
import { Figure, SectionHeading } from '../../components/admin/dashboardUi'
import { Alert } from '../../components/common/Alert'
import { Icon } from '../../components/common/Icon'
import { ReviewSummaryCards } from '../../components/staff/review/ReviewSummaryCards'
import { getErrorMessage } from '../../services/apiError'
import { adminDashboardService } from '../../services/adminDashboardService'
import { USE_MOCK } from '../../services/config'
import type { AdminDashboard, DashboardPeriod } from '../../types/adminDashboard'
import { formatCount, formatRate } from '../../utils/format'

const PERIODS: { id: DashboardPeriod; label: string; name: string }[] = [
  { id: '7D', label: '7D', name: '7 ngày qua' },
  { id: '30D', label: '30D', name: '30 ngày qua' },
  { id: '90D', label: '90D', name: '90 ngày qua' },
  { id: 'YTD', label: 'YTD', name: 'Từ đầu năm' },
]

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Đang tải" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 min-[1500px]:grid-cols-6">
        {PERIODS.concat(PERIODS).slice(0, 6).map((_, index) => <div key={index} className="h-30 animate-pulse rounded-lg bg-luna-card" />)}
      </div>
      <div className="h-72 animate-pulse rounded-lg bg-luna-card" />
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="h-96 animate-pulse rounded-lg bg-luna-card" />
        <div className="h-96 animate-pulse rounded-lg bg-luna-card" />
      </div>
    </div>
  )
}

function Marketplace({ data }: { data: AdminDashboard }) {
  const { auctions, users } = data
  return (
    <section>
      <SectionHeading>Đấu giá và người dùng</SectionHeading>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-luna-card p-4 sm:grid-cols-4 sm:p-5 min-[1500px]:grid-cols-7">
        <Figure label="Phiên đang diễn ra" value={formatCount(auctions.live)} note="Right now" />
        <Figure label="Phiên đã đóng" value={formatCount(auctions.closed)} />
        <Figure
          label="Tỉ lệ bán được"
          value={auctions.sell_through_rate === null ? '—' : formatRate(auctions.sell_through_rate)}
          note={auctions.previous_sell_through_rate === null ? 'Chỉ tính phiên đã thanh toán' : `Kỳ trước ${formatRate(auctions.previous_sell_through_rate)}`}
        />
        <Figure
          label="Lượt đặt TB mỗi phiên"
          value={auctions.average_bids === null ? '—' : auctions.average_bids.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}
        />
        <Figure label="Người đặt giá" value={formatCount(users.active_bidders)} note={`Kỳ trước ${formatCount(users.previous_active_bidders)}`} />
        <Figure label="Người đặt giá mới" value={formatCount(users.new_buyers)} note="First bid this period" />
        <Figure label="Người bán mới" value={formatCount(users.new_sellers)} note="First auction this period" />
      </dl>
    </section>
  )
}

export function AdminDashboardPage() {
  const [period, setPeriod] = useState<DashboardPeriod>('30D')
  const [data, setData] = useState<AdminDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const stale = data !== null && data.period !== period

  useEffect(() => {
    let active = true
    adminDashboardService
      .getAdminDashboard(period)
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [period, attempt])

  return (
    <>
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-4xl font-normal text-luna-text">Bảng điều khiển quản trị</h1>
            {USE_MOCK && <span className="nx-tag nx-tag-rust">Dữ liệu mẫu</span>}
          </div>
          <div role="group" aria-label="Kỳ báo cáo" className="flex gap-1.5">
            {PERIODS.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.name}
                aria-label={item.name}
                aria-pressed={period === item.id}
                onClick={() => setPeriod(item.id)}
                className={`nx-tag min-h-8 cursor-pointer px-3 transition-transform hover:-translate-y-px ${period === item.id ? 'nx-tag-gold' : ''}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <p className="max-w-3xl text-sm text-luna-body">
          {USE_MOCK
            ? 'Số liệu minh hoạ vì ứng dụng đang chạy dữ liệu mẫu.'
            : 'Số liệu thật từ đơn đã thanh toán, phiên đấu giá và lượt đặt giá, theo giờ Việt Nam. Mục "Chưa ghi nhận" cần dữ liệu phí, giải ngân hoặc vận chuyển mà hệ thống chưa lưu.'}
        </p>
      </header>

      {error && (
        <Alert>
          Could not load the dashboard. {error}{' '}
          <button type="button" onClick={() => setAttempt((count) => count + 1)} className="font-semibold underline">Thử lại</button>
        </Alert>
      )}

      {!data && !error && <DashboardSkeleton />}

      {data && (
        <div aria-busy={stale} className={`flex flex-col gap-8 transition-opacity duration-200 ${stale ? 'opacity-60' : ''}`}>
          <KpiBand kpis={data.kpis} comparison={data.comparison_label} />
          <div className="grid items-start gap-8 xl:grid-cols-2 xl:gap-5">
            <MoneyColumn data={data} />
            <DeliveryColumn data={data} />
          </div>
          <Marketplace data={data} />
        </div>
      )}

      <section>
        <SectionHeading>Kiểm duyệt sản phẩm</SectionHeading>
        <ReviewSummaryCards />
      </section>

      <Link to="/admin/staff/new" className="inline-flex items-center gap-2 self-start text-sm font-semibold text-luna-primary hover:text-luna-primary-soft">
        Create a staff account <Icon name="arrow_forward" className="text-base" />
      </Link>
    </>
  )
}
