import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import type { CodBatch, CodBatchStatus, PayoutItem, PayoutSource, PayoutStatus } from '../../../types/finance'
import { formatCount, formatRate } from '../../../utils/format'
import { isPayoutActionable } from '../../../utils/finance'
import { staffPayoutDetailPath } from '../../../utils/staffPaths'
import { financeCard, financePill, financeTag } from './financeStyles'

/** "1.428.650.000" + chữ "đ" nhỏ, giống mockup */
export function Money({ value, className = '', unitClassName = '' }: { value: number; className?: string; unitClassName?: string }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${className}`}>
      {formatCount(value)}
      <span className={`ml-1 font-semibold ${unitClassName}`}>đ</span>
    </span>
  )
}

type KpiTone = 'cyan' | 'coral' | 'plain'

const KPI_VALUE: Record<KpiTone, string> = {
  cyan: 'text-luna-primary',
  coral: 'text-luna-danger',
  plain: 'text-luna-text',
}
const KPI_LINE: Record<KpiTone, string> = {
  cyan: 'from-luna-primary/70 via-luna-primary/20 to-transparent',
  coral: 'from-luna-danger/70 via-luna-danger/20 to-transparent',
  plain: 'from-luna-muted/30 via-luna-muted/10 to-transparent',
}
const KPI_TAG: Record<KpiTone, string> = {
  cyan: 'border-luna-primary/40 bg-luna-primary/5 text-luna-primary',
  coral: 'border-luna-danger/50 bg-luna-danger-fill/60 text-luna-danger',
  plain: 'border-white/10 bg-luna-card text-luna-text',
}

export function FinanceKpi({
  title,
  tag,
  icon,
  value,
  tone,
}: {
  title: string
  /** Nhãn đếm ở góc phải, vd. "18 khoản" */
  tag?: string
  icon?: string
  value: number | undefined
  tone: KpiTone
}) {
  return (
    <div className={`${financeCard} relative flex min-w-0 flex-col gap-5 overflow-hidden p-6 [container-type:inline-size]`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-base leading-6 text-luna-text">{title}</p>
        {tag && <span className={`${financeTag} ${KPI_TAG[tone]}`}>{tag}</span>}
        {!tag && icon && <Icon name={icon} className="text-2xl text-luna-body" />}
      </div>
      {/* Cỡ chữ theo bề rộng thẻ để số tiền hàng chục tỷ không tràn ở lưới 4 cột */}
      <p className={`text-[clamp(1.25rem,9.5cqi,2rem)] font-bold leading-tight ${KPI_VALUE[tone]}`}>
        {value === undefined ? (
          <span className="inline-block h-9 w-48 animate-pulse rounded-md bg-white/5 align-middle" />
        ) : (
          <Money value={value} unitClassName="text-xl" />
        )}
      </p>
      <span aria-hidden className={`absolute inset-x-6 bottom-0 h-0.5 rounded-full bg-gradient-to-r ${KPI_LINE[tone]}`} />
    </div>
  )
}

const PAYOUT_STATUS: Record<PayoutStatus, { label: string; className: string; dot: boolean }> = {
  NOT_ELIGIBLE: { label: 'Chưa đủ điều kiện', className: 'border-white/10 bg-transparent text-luna-muted', dot: false },
  PENDING_APPROVAL: { label: 'Chờ duyệt', className: 'border-luna-danger/40 bg-luna-danger-fill/70 text-luna-danger', dot: true },
  ELIGIBLE: { label: 'Đủ điều kiện', className: 'border-luna-primary/40 bg-luna-primary/5 text-luna-primary', dot: true },
  ON_HOLD: { label: 'Đang giữ', className: 'border-luna-danger/60 bg-luna-danger-fill text-luna-danger', dot: true },
  RELEASED: { label: 'Đã giải ngân', className: 'border-luna-success/40 bg-luna-success/10 text-luna-success', dot: true },
  CANCELLED: { label: 'Đã huỷ (hoàn tiền người mua)', className: 'border-white/10 bg-transparent text-luna-muted', dot: false },
}

export function PayoutStatusPill({ status }: { status: PayoutStatus }) {
  // Trạng thái lạ (backend thêm mới) vẫn hiển thị được, không làm sập trang
  const s = PAYOUT_STATUS[status] ?? { label: status, className: 'border-white/10 bg-transparent text-luna-muted', dot: false }
  return (
    <span className={`${financePill} whitespace-nowrap ${s.className}`}>
      {s.dot && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />}
      {s.label}
    </span>
  )
}

const SOURCE: Record<PayoutSource, { label: string; className: string }> = {
  AUCTION: { label: 'Đấu giá', className: 'border-luna-primary/20 bg-luna-primary/10 text-luna-primary' },
  DIRECT_SALE: { label: 'Bán trực tiếp', className: 'border-white/10 bg-transparent text-luna-body' },
}

/** Nguồn phát sinh khoản tiền */
export function PayoutSourceChip({ source }: { source: PayoutSource }) {
  const s = SOURCE[source]
  return <span className={`${financeTag} whitespace-nowrap ${s.className}`}>{s.label}</span>
}

/** Biểu tượng "cần 2 người duyệt" cạnh số tiền, kèm tiến độ nếu đã có người duyệt */
export function ApprovalBadge({ item }: { item: PayoutItem }) {
  if (item.required_approvals < 2) return null
  // Tiến độ "1/2" chỉ có ý nghĩa khi khoản đã đề xuất và chờ duyệt cấp 2
  const done = item.status === 'PENDING_APPROVAL' ? item.approvals.length : 0
  const label = `Quy trình ${item.required_approvals} bước: đề xuất và người duyệt thứ hai${done ? `, đã xong ${done} bước` : ''}`
  return (
    <span title={label} aria-label={label} className="inline-flex items-center gap-1 rounded-md bg-luna-card px-1.5 py-0.5 text-xs font-semibold text-luna-body">
      <Icon name="group" className="text-sm! text-luna-primary" />
      {done ? `${done}/${item.required_approvals}` : item.required_approvals}
    </span>
  )
}

/** Nút "Xử lý" / "Xem" mở trang chi tiết; nhớ trang đang đứng để nút quay lại giữ nguyên bộ lọc */
export function PayoutAction({ item }: { item: PayoutItem }) {
  const location = useLocation()
  const actionable = isPayoutActionable(item)
  return (
    <Link
      to={staffPayoutDetailPath(item.payout_id)}
      state={{ from: `${location.pathname}${location.search}` }}
      aria-label={`${actionable ? 'Xử lý' : 'Xem'} khoản giải ngân của ${item.seller_name}`}
      className={
        actionable
          ? 'nx-gold inline-flex min-h-10 shrink-0 items-center px-4'
          : 'inline-flex min-h-10 shrink-0 items-center rounded-lg border border-white/10 bg-luna-card px-4 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary'
      }
    >
      {actionable ? 'Xử lý' : 'Xem'}
    </Link>
  )
}

export function PayoutTable({ items }: { items: PayoutItem[] | undefined }) {
  if (!items) {
    return (
      <div className="flex flex-col gap-3 pt-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
        ))}
      </div>
    )
  }
  if (items.length === 0) {
    return (
      <p className="flex flex-col items-center gap-2 py-12 text-center text-sm text-luna-muted">
        <Icon name="task_alt" className="text-3xl text-luna-primary" />
        Không còn khoản giải ngân nào cần xử lý.
      </p>
    )
  }
  return (
    <>
    {/* Mobile: mỗi khoản là một thẻ để không phải cuộn ngang */}
    <ul className="flex flex-col border-t border-white/5 sm:hidden">
      {items.map((item) => (
        <li key={item.payout_id} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-b-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-base font-medium text-luna-text">{item.seller_name}</p>
              <p className="mt-0.5 line-clamp-1 text-sm text-luna-muted">{item.product_name}</p>
            </div>
            <PayoutStatusPill status={item.status} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex flex-wrap items-center gap-2">
              <Money value={item.net_amount} className="text-lg font-bold text-luna-text" unitClassName="text-xs text-luna-muted" />
              <ApprovalBadge item={item} />
            </span>
            <PayoutAction item={item} />
          </div>
        </li>
      ))}
    </ul>
    <div className="-mx-6 hidden overflow-x-auto px-6 sm:-mx-8 sm:block sm:px-8">
      <table className="w-full min-w-[560px] border-collapse text-left">
        <thead>
          <tr className="border-y border-white/5 text-xs font-semibold uppercase tracking-[0.08em] text-luna-muted">
            <th scope="col" className="py-4 pr-4 font-semibold">Người bán</th>
            <th scope="col" className="px-4 py-4 text-right font-semibold">Thực nhận</th>
            <th scope="col" className="px-4 py-4 text-center font-semibold">Trạng thái</th>
            <th scope="col" className="py-4 pl-4 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.payout_id} className="border-b border-white/5 last:border-b-0">
              <td className="py-5 pr-4">
                <p className="text-base font-medium text-luna-text">{item.seller_name}</p>
                <p className="mt-0.5 line-clamp-1 text-sm text-luna-muted">{item.product_name}</p>
              </td>
              <td className="px-4 py-5 text-right">
                <span className="inline-flex items-center justify-end gap-2">
                  <ApprovalBadge item={item} />
                  <Money value={item.net_amount} className="text-base font-bold text-luna-text" unitClassName="text-xs text-luna-muted" />
                </span>
              </td>
              <td className="px-4 py-5 text-center">
                <PayoutStatusPill status={item.status} />
              </td>
              <td className="py-5 pl-4 text-right">
                <PayoutAction item={item} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  )
}

const COD_STATUS: Record<CodBatchStatus, { label: (b: CodBatch) => string; className: string }> = {
  MATCHED: {
    label: (b) => `Khớp ${formatRate(b.match_rate ?? 1, 0)}`,
    className: 'border-luna-primary/50 bg-luna-primary/10 text-luna-primary',
  },
  RECONCILED: { label: () => 'Đã đối soát', className: 'border-white/10 bg-luna-card text-luna-text' },
  COMPLETED: { label: () => 'Đã hoàn tất', className: 'border-white/5 bg-transparent text-luna-muted' },
}

export function CodPanel({ batches }: { batches: CodBatch[] | undefined }) {
  return (
    <section aria-labelledby="cod-title" className={`${financeCard} flex flex-col p-6 sm:p-8`}>
      <h2 id="cod-title" className="bm-ui-title text-2xl text-luna-text sm:text-[1.75rem]">
        Đối soát COD gần đây
      </h2>
      <p className="mt-2 text-base leading-6 text-luna-muted">Các đợt đối soát tiền thu hộ từ đối tác vận chuyển.</p>
      <ul className="mt-6 flex flex-col border-t border-white/5">
        {!batches &&
          Array.from({ length: 3 }, (_, i) => (
            <li key={i} className="py-4">
              <div className="h-14 animate-pulse rounded-lg bg-white/[0.03]" />
            </li>
          ))}
        {batches?.map((b) => {
          const s = COD_STATUS[b.status]
          return (
            <li key={b.batch_id} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-b-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex min-w-0 items-center gap-2 rounded-md bg-luna-bg px-2.5 py-1 text-sm text-luna-text">
                  <Icon name="local_shipping" className="text-base text-luna-muted" />
                  <span className="truncate">
                    {b.period_label} · {b.carrier}
                  </span>
                </span>
                <span className={`${financePill} ${s.className}`}>{s.label(b)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base text-luna-body">
                  Số đơn: <b className="font-bold tabular-nums text-luna-text">{formatCount(b.order_count)} đơn</b>
                </span>
                <Money value={b.amount} className="text-lg font-bold text-luna-text" unitClassName="text-xs text-luna-muted" />
              </div>
            </li>
          )
        })}
        {batches?.length === 0 && <li className="py-8 text-center text-sm text-luna-muted">Chưa có đợt đối soát nào.</li>}
      </ul>
    </section>
  )
}

/** Chân trang chung của khu Tài chính */
export function FinanceFooter() {
  return (
    <footer className="flex flex-col gap-2 border-t border-white/5 pt-6 text-sm text-luna-muted sm:flex-row sm:items-center sm:justify-between">
      <p className="font-semibold">© 2026 Luna Cyana Finance Station · Internal Operations Only</p>
      <p className="flex items-center gap-4 font-mono text-xs uppercase tracking-[0.12em]">
        <span className="inline-flex items-center gap-2 text-luna-primary">
          <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Live secure
        </span>
        <span aria-hidden className="h-4 w-px bg-white/10" />
        <span>Station ID: HN-FIN-02</span>
      </p>
    </footer>
  )
}
