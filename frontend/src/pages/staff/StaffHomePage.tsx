import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Photo } from '../../components/staff/review/ReviewGallery'
import { ReviewHistoryTable } from '../../components/staff/review/ReviewHistoryTable'
import { reviewCard } from '../../components/staff/review/reviewStyles'
import { useCountdown } from '../../hooks/useCountdown'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { reviewTaskService } from '../../services/reviewTaskService'
import { useAuth } from '../../state/authStore'
import type { ReviewHistoryItem, ReviewQueueTask, ReviewRequestDetail } from '../../types/reviewTask'
import { formatCount, formatDong, pad2 } from '../../utils/format'
import { canHandleComplaints, canManageAuctions, canViewFinance, canViewReviewQueue, canViewWarehouse } from '../../utils/permissions'
import { StaffAuctionDashboardPage } from './auction/StaffAuctionDashboardPage'
import { StaffFinanceDashboardPage } from './finance/StaffFinanceDashboardPage'
import { StaffSupportDashboardPage } from './support/StaffSupportDashboardPage'
import { StaffWarehouseDashboardPage } from './warehouse/StaffWarehouseDashboardPage'
import { REVIEW_DAILY_TARGET, REVIEW_LEASE_MS, REVIEW_MAX_IN_PROGRESS, REVIEW_SLA_WARNING_MS, startOfTodayVn } from '../../utils/reviewConfig'
import { INVENTORY_LABEL } from '../../utils/reviewCriteria'
import { STAFF_REVIEW_PATH, staffReviewDetailPath } from '../../utils/staffPaths'
import { sameUser } from '../../utils/sameUser'

/** Tự làm mới số liệu mỗi 30 giây ("Cập nhật theo thời gian thực") */
const POLL_MS = 30_000

const todayLabel = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

/** Mỗi khối tải độc lập: một API lỗi chỉ làm khối đó báo lỗi, không làm hỏng cả trang. null = khối đó lỗi */
interface DashboardData {
  /** null khi không đọc được danh sách đang xử lý */
  holding: number | null
  mine: ReviewQueueTask | null
  detail: ReviewRequestDetail | null
  openCount: number | null
  avgWaitMinutes: number | null
  slaAtRisk: number | null
  doneToday: number | null
  recent: ReviewHistoryItem[] | null
  errors: { inProgress?: string; open?: string; doneToday?: string; recent?: string; detail?: string }
}

const reason = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' ? getErrorMessage(r.reason) : undefined)

async function loadDashboard(userId: number | string | undefined): Promise<DashboardData> {
  const [inProgress, open, today, recent] = await Promise.allSettled([
    reviewTaskService.listReviewTasks({ status: 'IN_PROGRESS', size: 100 }),
    reviewTaskService.listReviewTasks({ status: 'OPEN', size: 100 }),
    reviewTaskService.listMyReviewHistory({ decided_from: startOfTodayVn(), size: 1 }),
    reviewTaskService.listMyReviewHistory({ size: 4 }),
  ])
  const errors: DashboardData['errors'] = {
    inProgress: reason(inProgress),
    open: reason(open),
    doneToday: reason(today),
    recent: reason(recent),
  }

  const mine = inProgress.status === 'fulfilled'
    ? inProgress.value.data.find((t) => userId != null && sameUser(t.assignee_id, userId)) ?? null
    : null
  let detail: ReviewRequestDetail | null = null
  if (mine) {
    try {
      detail = await reviewTaskService.getReviewRequest(mine.review.request_id)
    } catch (cause) {
      errors.detail = getErrorMessage(cause)
    }
  }

  const now = Date.now()
  const openRows = open.status === 'fulfilled' ? open.value.data : null
  const waits = (openRows ?? []).map((t) => now - Date.parse(t.created_at)).filter((ms) => ms >= 0)
  return {
    holding: inProgress.status === 'fulfilled' ? (mine ? 1 : 0) : null,
    mine,
    detail,
    openCount: open.status === 'fulfilled' ? open.value.pagination.total_items : null,
    avgWaitMinutes: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length / 60_000) : null,
    slaAtRisk: openRows ? openRows.filter((t) => t.review.sla_due_at && Date.parse(t.review.sla_due_at) - now <= REVIEW_SLA_WARNING_MS).length : null,
    doneToday: today.status === 'fulfilled' ? today.value.pagination.total_items : null,
    recent: recent.status === 'fulfilled' ? recent.value.data : null,
    errors,
  }
}

/** Dòng báo lỗi nhỏ của một khối */
function BlockError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg border border-luna-danger/30 bg-luna-danger-fill/30 px-3 py-2 text-xs text-luna-danger">
      <Icon name="error" className="text-base!" />
      <span>{children}</span>
    </p>
  )
}

function waitText(minutes: number) {
  if (minutes < 60) return `${minutes} phút`
  const h = Math.floor(minutes / 60)
  return `${h} giờ ${pad2(minutes % 60)} phút`
}

type StaffUser = ReturnType<typeof useAuth>['user']

/** Dashboard theo nhóm, thứ tự hiển thị ở thanh chọn (nhóm đầu tiên nhân viên có là mặc định) */
const GROUP_DASHBOARDS: { key: string; label: string; icon: string; allowed: (user: StaffUser) => boolean }[] = [
  { key: 'kiem-duyet', label: 'Kiểm duyệt', icon: 'fact_check', allowed: canViewReviewQueue },
  { key: 'kho', label: 'Kho & vận hành', icon: 'warehouse', allowed: canViewWarehouse },
  { key: 'dau-gia', label: 'Đấu giá', icon: 'gavel', allowed: canManageAuctions },
  { key: 'tai-chinh', label: 'Tài chính', icon: 'account_balance', allowed: canViewFinance },
  { key: 'cham-soc', label: 'Chăm sóc khách hàng', icon: 'support_agent', allowed: canHandleComplaints },
]

/**
 * Trang chủ Staff: dashboard của nhóm nhân viên thuộc về. Nhân viên nhiều nhóm (vd FINANCE + REVIEW)
 * chọn dashboard ở thanh trên cùng; lựa chọn nằm trên URL (?nhom=tai-chinh) để tải lại vẫn giữ.
 */
export function StaffHomePage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const available = GROUP_DASHBOARDS.filter((d) => d.allowed(user))
  if (available.length === 0) {
    return (
      <section className={reviewCard}>
        <h1 className="bm-ui-title text-2xl text-luna-text">Bảng điều khiển cá nhân</h1>
        <p className="mt-2 text-sm text-luna-muted">
          Tài khoản của bạn chưa thuộc nhóm nghiệp vụ nào nên chưa có bảng điều khiển. Liên hệ Admin nếu cần được phân quyền.
        </p>
      </section>
    )
  }
  const current = available.find((d) => d.key === params.get('nhom')) ?? available[0]
  const board =
    current.key === 'kho' ? <StaffWarehouseDashboardPage />
      : current.key === 'dau-gia' ? <StaffAuctionDashboardPage />
        : current.key === 'tai-chinh' ? <StaffFinanceDashboardPage />
          : current.key === 'cham-soc' ? <StaffSupportDashboardPage />
            : <ReviewDashboard userId={user?.user_id} />
  if (available.length === 1) return board
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Chọn bảng điều khiển theo nhóm" className="flex flex-wrap gap-2">
        {available.map((d) => {
          const active = d.key === current.key
          return (
            <button
              key={d.key}
              type="button"
              aria-pressed={active}
              onClick={() => setParams(d.key === available[0].key ? {} : { nhom: d.key }, { replace: true })}
              className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors ${
                active ? 'border-luna-primary/60 bg-luna-primary/10 text-luna-primary-soft' : 'border-white/10 bg-luna-card text-luna-body hover:text-luna-text'
              }`}
            >
              <Icon name={d.icon} className="text-base" />
              {d.label}
            </button>
          )
        })}
      </nav>
      {board}
    </div>
  )
}

function ReviewDashboard({ userId }: { userId: number | string | undefined }) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const reload = useCallback(() => {
    setRefreshing(true)
    setReloadKey((k) => k + 1)
  }, [])

  useEffect(() => {
    let active = true
    loadDashboard(userId)
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
      .finally(() => active && setRefreshing(false))
    return () => {
      active = false
    }
  }, [userId, reloadKey])

  useEffect(() => {
    const id = window.setInterval(() => setReloadKey((k) => k + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  const holding = data?.holding ?? 0
  const percent = data?.doneToday != null ? Math.round((data.doneToday / REVIEW_DAILY_TARGET) * 100) : 0
  const errs = data?.errors ?? {}

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="bm-ui-title text-[2rem] text-luna-text sm:text-[2.5rem]">Bảng điều khiển cá nhân</h1>
          <p className="mt-1 max-w-xl text-base text-luna-body">Tổng quan công việc và nhiệm vụ kiểm duyệt sản phẩm hôm nay</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-luna-surface px-4 text-sm font-semibold capitalize text-luna-text">
            <Icon name="calendar_today" className="text-lg!" />
            {todayLabel.format(new Date())}
          </span>
          <button
            type="button"
            onClick={reload}
            disabled={refreshing}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-luna-surface px-4 text-sm font-semibold text-luna-text transition hover:text-luna-primary disabled:opacity-60"
          >
            <Icon name="sync" className={`text-lg! ${refreshing ? 'animate-spin' : ''}`} />
            Tải lại dữ liệu
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          Không tải được dữ liệu. {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-luna-primary/30 bg-luna-primary/[0.07] px-4 py-3 text-sm text-luna-primary-soft">
          {notice}
        </div>
      )}

      <section aria-label="Số liệu" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Đang xử lý"
          value={data?.holding ?? null}
          unit={`/ ${REVIEW_MAX_IN_PROGRESS} tối đa`}
          icon="lock"
          note={errs.inProgress ? <span className="text-luna-danger">Không tải được: {errs.inProgress}</span> : holding ? `${holding} hồ sơ đang khoá quyền thẩm định` : 'Chưa giữ hồ sơ nào'}
        />
        <KpiCard
          title="Chờ nhận trong hàng đợi"
          value={data?.openCount ?? null}
          unit="hồ sơ khả dụng"
          icon="schedule"
          note={
            errs.open ? (
              <span className="text-luna-danger">Không tải được: {errs.open}</span>
            ) : data?.avgWaitMinutes != null ? (
              <>
                Thời gian chờ TB: <b className="text-luna-text">{waitText(data.avgWaitMinutes)}</b>
              </>
            ) : (
              'Hàng đợi đang trống'
            )
          }
        />
        <KpiCard
          title="Hoàn thành hôm nay"
          value={data?.doneToday ?? null}
          unit={`/ ${REVIEW_DAILY_TARGET} hồ sơ mốc`}
          icon="verified"
          highlight
          note={errs.doneToday ? <span className="text-luna-danger">Không tải được lịch sử duyệt hôm nay. {errs.doneToday}</span> : <span className="text-luna-primary">Đạt {percent}% chỉ tiêu ca trực</span>}
        />
        <KpiCard
          title="Sắp quá hạn SLA"
          value={data?.slaAtRisk ?? null}
          unit="hồ sơ tồn đọng"
          icon={data?.slaAtRisk ? 'priority_high' : 'check_circle'}
          danger={!!data?.slaAtRisk}
          note={errs.open ? <span className="text-luna-danger">Không tải được hàng đợi</span> : data?.slaAtRisk ? <span className="text-luna-danger">Cần ưu tiên nhận xử lý ngay</span> : 'Không có hồ sơ sắp quá hạn'}
        />
      </section>

      {!data ? (
        !error && <p className="text-sm text-luna-muted">Đang tải…</p>
      ) : errs.inProgress ? (
        <BlockError>Không tải được hồ sơ bạn đang giữ. {errs.inProgress}</BlockError>
      ) : data.mine && !data.detail ? (
        <BlockError>
          Bạn đang giữ một hồ sơ nhưng không tải được chi tiết. {errs.detail}{' '}
          <Link to={staffReviewDetailPath(data.mine.review.request_id)} className="font-semibold underline">Mở hồ sơ</Link>
        </BlockError>
      ) : data.mine && data.detail ? (
        <CurrentTask
          task={data.mine}
          detail={data.detail}
          onReleased={(name) => {
            setNotice(`Đã trả "${name}" về hàng đợi chung.`)
            reload()
          }}
        />
      ) : (
        <EmptyTask />
      )}

      <section aria-labelledby="recent-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span aria-hidden className="h-7 w-1.5 rounded-full bg-luna-primary" />
            <h2 id="recent-title" className="text-2xl font-bold text-luna-text">Hoàn thành gần đây</h2>
            {data?.recent && (
              <span className="rounded-full bg-luna-card px-2.5 py-0.5 font-mono text-[0.6875rem] font-bold text-luna-body">
                {data.recent.length} HỒ SƠ
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="flex items-center gap-1.5 text-luna-muted">
              <Icon name="sync_alt" className="text-base!" /> Cập nhật theo thời gian thực
            </span>
            <Link to="/staff/review/history" className="font-semibold text-luna-primary hover:text-luna-primary-soft">
              Xem toàn bộ lịch sử →
            </Link>
          </div>
        </div>
        {!data ? null : !data.recent ? (
          <BlockError>Không tải được lịch sử duyệt. {errs.recent}</BlockError>
        ) : data.recent.length === 0 ? (
          <p className={`text-sm text-luna-muted ${reviewCard}`}>Bạn chưa hoàn thành hồ sơ nào.</p>
        ) : (
          <ReviewHistoryTable rows={data.recent} />
        )}
      </section>
    </div>
  )
}

function KpiCard({
  title,
  value,
  unit,
  icon,
  note,
  highlight = false,
  danger = false,
}: {
  title: string
  value: number | null
  unit: string
  icon: string
  note: ReactNode
  highlight?: boolean
  danger?: boolean
}) {
  return (
    <div className={`rounded-xl border bg-luna-surface p-6 ${highlight ? 'border-luna-primary/40' : 'border-white/5'}`}>
      <p className="text-base font-semibold text-luna-text">{title}</p>
      <p className="mt-4 flex items-baseline gap-2">
        <span className={`text-5xl font-bold tabular-nums ${danger ? 'text-luna-danger' : highlight ? 'text-luna-primary' : 'text-luna-text'}`}>
          {value ?? '–'}
        </span>
        <span className="text-base text-luna-muted">{unit}</span>
      </p>
      <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-luna-body">
        <Icon name={icon} className={`mt-0.5 text-lg! ${danger ? 'text-luna-danger' : highlight ? 'text-luna-primary' : 'text-luna-muted'}`} />
        <span>{note}</span>
      </p>
    </div>
  )
}

function CurrentTask({ task, detail, onReleased }: { task: ReviewQueueTask; detail: ReviewRequestDetail; onReleased: (name: string) => void }) {
  const navigate = useNavigate()
  const now = useNow(1000)
  const left = useCountdown(task.lease_expires_at ?? undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const product = detail.product
  const claimedAt = task.claimed_at ? Date.parse(task.claimed_at) : null
  const elapsed = claimedAt ? Math.max(0, Math.floor((now - claimedAt) / 1000)) : 0
  const remainingMs = task.lease_expires_at ? Math.max(0, Date.parse(task.lease_expires_at) - now) : 0
  const leaseText = left ? `${pad2(left.h)}:${pad2(left.m)}:${pad2(left.s)}` : '--:--:--'
  const expired = left?.done ?? false
  const kind =
    detail.type === 'EDIT'
      ? 'CHỈNH SỬA SẢN PHẨM'
      : detail.inventory_type === 'CONSIGNMENT'
        ? 'THÊM VÀO KHO KÝ GỬI'
        : 'ĐĂNG BÁN MỚI'
  const seller = detail.seller

  async function release() {
    setBusy(true)
    setError(null)
    try {
      await reviewTaskService.releaseTask(task.task_id)
      onReleased(product.name)
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="current-task-title"
      className="rounded-2xl border border-white/5 bg-[radial-gradient(ellipse_at_80%_0%,rgb(116_220_229/0.08),transparent_55%),#061b2a] p-6 sm:p-8"
    >
      <div className="flex items-start gap-4">
        <span className="grid size-11 place-items-center rounded-lg bg-luna-card text-luna-primary">
          <Icon name="assignment_turned_in" className="text-2xl!" />
        </span>
        <div>
          <h2 id="current-task-title" className="text-2xl font-bold text-luna-text">Task đang xử lý</h2>
          <p className="text-base text-luna-body">Quyền xử lý độc quyền 2 giờ, tính từ lúc nhận task (lease)</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-5 rounded-xl bg-luna-card/60 p-5 sm:flex-row">
            <div className="relative h-48 w-full shrink-0 overflow-hidden rounded-lg sm:w-56">
              {product.image_urls[0] ? (
                <Photo url={product.image_urls[0]} alt={product.name} className="size-full object-cover" />
              ) : (
                <span className="block size-full bg-luna-bg" />
              )}
              {product.serial && (
                <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[0.6875rem] text-luna-primary">{product.serial}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-luna-bg px-2.5 py-1 text-xs font-bold tracking-wide text-luna-text">{kind}</span>
              </div>
              <span className="mt-2 inline-block rounded bg-luna-primary/10 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-luna-primary">
                {product.category} · {INVENTORY_LABEL[detail.inventory_type]}
              </span>
              <h3 className="mt-2 text-xl font-bold leading-snug text-luna-text">{product.name}</h3>
              <p className="mt-1 line-clamp-2 text-sm leading-6 text-luna-body">{product.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <span className="flex items-center gap-1.5 text-luna-muted">
                  <Icon name="badge" className="text-lg!" /> Người gửi:
                </span>
                <b className="text-luna-text">{seller?.name ?? detail.seller_name ?? 'Không rõ'}</b>
                {seller && (
                  <span className="rounded bg-luna-bg px-2.5 py-1 font-mono text-[0.6875rem] font-bold text-luna-primary">
                    UY TÍN {seller.reputation_score != null ? `${formatCount(seller.reputation_score)}/100` : 'CHƯA CÓ'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Thời gian nhận task" value={claimedAt ? clock.format(new Date(claimedAt)) : '—'} />
            <Stat label="Đã thẩm định trong" value={`${pad2(Math.floor(elapsed / 60))}:${pad2(elapsed % 60)}`} accent />
            {product.price != null ? (
              <Stat label="Giá bán (Seller đặt, chỉ xem)" value={formatDong(product.price)} strong />
            ) : (
              <Stat label="Giá" value="Do bộ phận đấu giá định giá sau" />
            )}
          </dl>
        </div>

        <aside aria-label="Hạn giữ quyền" className="flex flex-col gap-4 rounded-xl bg-luna-card/60 p-5">
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs font-bold tracking-wider text-luna-body">HẠN GIỮ QUYỀN (LEASE)</p>
            <Icon name="timer" className="text-xl! text-luna-primary" />
          </div>
          <div className={`rounded-lg border p-4 text-center ${expired ? 'border-luna-danger/50' : 'border-luna-primary/20'}`}>
            <p role="timer" className={`font-mono text-[2.75rem] font-bold leading-none tabular-nums ${expired ? 'text-luna-danger' : 'text-luna-primary'}`}>
              {leaseText}
            </p>
            <p className="mt-2 text-xs text-luna-muted">{expired ? 'Quyền xử lý đã hết hạn' : 'Đếm ngược tự động trả quyền xử lý'}</p>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-luna-bg" aria-hidden>
            <div className="h-full rounded-full bg-luna-primary transition-[width]" style={{ width: `${Math.min(100, (remainingMs / REVIEW_LEASE_MS) * 100)}%` }} />
          </div>
          <p className="flex items-start gap-2 rounded-lg bg-luna-bg/70 p-3 text-sm leading-6 text-luna-text">
            <Icon name="info" className="mt-0.5 text-base! text-luna-muted" />
            <span>
              Quyền xử lý sẽ tự động trả về hàng đợi chung nếu không hoàn tất trong <b className="font-mono text-luna-primary">{leaseText}</b> để tránh giữ task.
            </span>
          </p>
          {error && <p role="alert" className="text-xs text-luna-danger">{error}</p>}
          <button
            type="button"
            onClick={() => navigate(staffReviewDetailPath(detail.request_id))}
            disabled={expired}
            className="nx-gold inline-flex min-h-12 items-center justify-center gap-2 px-5 text-base!"
          >
            Tiếp tục xử lý <Icon name="arrow_forward" className="text-lg!" />
          </button>
          <button
            type="button"
            onClick={() => void release()}
            disabled={busy || expired}
            className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-luna-text transition hover:text-luna-primary disabled:opacity-50"
          >
            <Icon name="undo" className="text-lg!" /> {busy ? 'Đang trả…' : 'Trả về hàng đợi'}
          </button>
        </aside>
      </div>
    </section>
  )
}

function Stat({ label, value, accent = false, strong = false }: { label: string; value: string; accent?: boolean; strong?: boolean }) {
  return (
    <div className="rounded-lg bg-luna-card/60 px-4 py-3">
      <dt className="text-sm text-luna-body">{label}</dt>
      <dd className={`mt-1 tabular-nums ${strong ? 'text-xl font-bold text-luna-text' : accent ? 'text-lg font-bold text-luna-primary' : 'text-lg font-bold text-luna-text'}`}>
        {value}
      </dd>
    </div>
  )
}

function EmptyTask() {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-white/5 bg-luna-surface p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-4">
        <span className="grid size-12 place-items-center rounded-lg bg-luna-card text-luna-body">
          <Icon name="inbox" className="text-2xl!" />
        </span>
        <div>
          <p className="text-lg font-semibold text-luna-text">Bạn chưa nhận task nào</p>
          <p className="text-sm text-luna-muted">Chọn hồ sơ từ hàng đợi chung để bắt đầu phiên thẩm định kế tiếp.</p>
        </div>
      </div>
      <Link to={STAFF_REVIEW_PATH} className="inline-flex min-h-10 items-center gap-2 self-start rounded-lg bg-luna-card px-4 text-sm font-semibold text-luna-primary hover:text-luna-primary-soft sm:self-auto">
        Đến hàng đợi chung <Icon name="arrow_forward" className="text-lg!" />
      </Link>
    </section>
  )
}
