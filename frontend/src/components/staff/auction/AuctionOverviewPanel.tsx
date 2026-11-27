import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import type { AuctionOpsKpis, ConsignmentQueueResponse, SessionListResponse } from '../../../types/staffAuction'
import { formatCount, formatDong, formatRate } from '../../../utils/format'
import { STAFF_AUCTION_PATHS } from '../../../utils/staffPaths'

/** undefined: đang tải · null: không tải được */
type Source<T> = T | null | undefined

const decimal1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
/** Tiền lớn rút gọn để vừa cột số: 533.700.000.000 → "533,7 tỷ đ" */
const bigMoney = (n: number) => (n >= 1e9 ? `${decimal1.format(n / 1e9)} tỷ đ` : formatDong(n))

const ACTIVITY = { ACTIVE: 'Nhịp đặt giá tích cực', CALM: 'Nhịp đặt giá ổn định' } as const

/**
 * Tổng quan vận hành của nhóm AUCTION: gom số liệu của dashboard, "Danh sách phiên" và "Hàng đợi ký gửi"
 * thành hai mảng việc. Mỗi mảng có một con số chính (việc cần nhìn trước) và danh sách số phụ.
 */
export function AuctionOverviewPanel({
  kpis,
  sessions,
  queue,
  rangeLabel,
}: {
  kpis: AuctionOpsKpis | undefined
  sessions: Source<Pick<SessionListResponse, 'kpis' | 'month_label'>>
  queue: Source<Pick<ConsignmentQueueResponse, 'summary' | 'next_up'>>
  /** "hôm nay" / "7 ngày qua": khoảng thời gian của tỷ lệ gõ búa */
  rangeLabel: string
}) {
  const sk = sessions?.kpis
  const q = queue?.summary
  const delta = kpis?.hammer_rate_delta
  const belowTarget = kpis?.hammer_rate != null && sk ? kpis.hammer_rate < sk.hammer_target : false
  const batchPct = q && q.batch_target_value > 0 ? Math.min(1, q.estimated_floor_value / q.batch_target_value) : null

  return (
    <section
      aria-label="Tổng quan vận hành"
      className="grid grid-cols-1 overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40 lg:grid-cols-2"
    >
      <Group
        title="Phiên đấu giá"
        to={STAFF_AUCTION_PATHS.sessions}
        linkLabel="Mở danh sách phiên"
        meta={sessions?.month_label && <>Chu kỳ tháng <span className="luna-num">{sessions.month_label}</span></>}
        heroLabel="Đang diễn ra"
        heroValue={kpis?.live_sessions}
        heroUnit="phiên"
        heroTone={kpis?.live_sessions ? 'text-luna-primary' : 'text-luna-text'}
        heroNote={
          kpis && (
            <>
              <Num>{formatCount(kpis.live_bids)}</Num> lượt đặt giá
              {kpis.live_activity && <> · {ACTIVITY[kpis.live_activity]}</>}
            </>
          )
        }
        failed={sessions === null}
        rows={[
          { label: 'Có lịch trong hôm nay', value: sk && <Num>{formatCount(sk.sessions_today)}</Num> },
          { label: 'Sắp mở trong 24 giờ', value: kpis && <Num>{formatCount(kpis.upcoming_24h)}</Num>, note: kpis?.upcoming_note ?? undefined },
          {
            label: 'Lô chờ lên sàn',
            value: sk && <Num>{formatCount(sk.lots_waiting_week)}</Num>,
            note: sk && `${formatRate(sk.appraisal_complete_rate, 0)} đã giám định xong`,
          },
          {
            label: 'Tổng giá khởi điểm chu kỳ',
            value: sk && <Num>{bigMoney(sk.opening_total)}</Num>,
            note: sk && (
              <span className={sk.opening_growth >= 0 ? 'text-luna-success' : 'text-luna-danger'}>
                {sk.opening_growth >= 0 ? '+' : '−'}
                {decimal1.format(Math.abs(sk.opening_growth) * 100)}% so với kỳ trước
              </span>
            ),
          },
          {
            label: `Tỷ lệ gõ búa (${rangeLabel})`,
            value: kpis?.hammer_rate != null && <Num className={belowTarget ? 'text-luna-danger' : 'text-luna-text'}>{formatRate(kpis.hammer_rate)}</Num>,
            note: (sk || delta != null) && (
              <>
                {sk && <>Mục tiêu <span className="luna-num">{formatRate(sk.hammer_target, 0)}</span></>}
                {sk && delta != null && ' · '}
                {delta != null && (
                  <span className={delta >= 0 ? 'text-luna-success' : 'text-luna-danger'}>
                    {delta >= 0 ? '+' : '−'}
                    {formatRate(Math.abs(delta))} so với kỳ trước
                  </span>
                )}
              </>
            ),
          },
        ]}
      />
      <Group
        title="Ký gửi"
        to={STAFF_AUCTION_PATHS.consignments}
        linkLabel="Mở hàng đợi ký gửi"
        meta={q?.batch_label}
        heroLabel="Chờ tiếp nhận"
        heroValue={q?.open}
        heroUnit="yêu cầu"
        heroTone={q?.open ? 'text-[#f5b94a]' : 'text-luna-text'}
        heroNote={
          q && (
            <>
              <Num>+{formatCount(q.open_new_today)}</Num> hồ sơ mới hôm nay
              {kpis?.vip_priority ? (
                <>
                  {' '}
                  · <Num className="text-luna-primary">{formatCount(kpis.vip_priority)}</Num> ưu tiên VIP
                </>
              ) : null}
            </>
          )
        }
        failed={queue === null}
        last
        rows={[
          {
            label: 'Đang định giá',
            value: q && <Num>{formatCount(q.in_progress)}</Num>,
            note: q && <><span className="luna-num">{q.appraisers}</span> chuyên viên đang giữ hồ sơ</>,
          },
          {
            label: 'Đã duyệt hôm nay',
            value: q && <Num>{formatCount(q.done_today)}</Num>,
            note: q && (
              <span className={q.sla_rate >= 1 ? 'text-luna-success' : undefined}>
                <span className="luna-num">{formatRate(q.sla_rate, 0)}</span> đúng SLA
              </span>
            ),
          },
          {
            label: 'Giá trị ước tính lên sàn',
            value: q && <Num>{bigMoney(q.estimated_floor_value)}</Num>,
            note: q && batchPct != null && (
              <span className="flex items-center gap-2">
                <span
                  role="meter"
                  aria-label="Tiến độ so với chỉ tiêu đợt"
                  aria-valuenow={Math.round(batchPct * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-1 w-20 overflow-hidden rounded-full bg-white/10"
                >
                  <span className="block h-full rounded-full bg-luna-primary" style={{ width: `${batchPct * 100}%` }} />
                </span>
                <span className="luna-num">{Math.round(batchPct * 100)}%</span> chỉ tiêu {bigMoney(q.batch_target_value)}
              </span>
            ),
          },
        ]}
        footer={
          queue?.next_up && (
            <Link
              to={STAFF_AUCTION_PATHS.consignments}
              className="flex items-center justify-between gap-3 rounded-md border border-luna-line px-3 py-2.5 text-sm transition-colors hover:border-luna-primary/40"
            >
              <span className="min-w-0">
                <span className="block text-xs text-luna-body">Hồ sơ kế tiếp theo FIFO</span>
                <span className="block truncate font-medium text-luna-text">{queue.next_up.title}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-luna-primary">
                Nhận việc <Icon name="arrow_forward" className="text-base" />
              </span>
            </Link>
          )
        }
      />
    </section>
  )
}

function Num({ children, className = 'text-luna-text' }: { children: ReactNode; className?: string }) {
  return <span className={`luna-num font-semibold ${className}`}>{children}</span>
}

function Group({
  title,
  to,
  linkLabel,
  meta,
  heroLabel,
  heroValue,
  heroUnit,
  heroTone,
  heroNote,
  rows,
  footer,
  failed = false,
  last = false,
}: {
  title: string
  to: string
  linkLabel: string
  meta?: ReactNode
  heroLabel: string
  heroValue: number | undefined
  heroUnit: string
  heroTone: string
  heroNote?: ReactNode
  rows: { label: string; value: ReactNode; note?: ReactNode }[]
  footer?: ReactNode
  failed?: boolean
  last?: boolean
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-5 p-5 sm:p-6 ${last ? '' : 'border-b border-luna-line lg:border-b-0 lg:border-r'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-luna-text">
          {title}
          {meta && <span className="ml-2 text-xs font-normal text-luna-body">{meta}</span>}
        </h2>
        <Link to={to} aria-label={linkLabel} className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-luna-primary hover:underline">
          Mở <Icon name="arrow_forward" className="text-sm" />
        </Link>
      </div>

      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-luna-body">{heroLabel}</p>
        <p className="mt-1.5 flex items-baseline gap-2">
          <span className={`luna-num text-[2rem] font-bold leading-none tracking-tight ${heroTone}`}>{heroValue == null ? '–' : formatCount(heroValue)}</span>
          <span className="text-sm font-medium text-luna-body">{heroUnit}</span>
        </p>
        {heroNote && <p className="mt-2 text-xs text-luna-body">{heroNote}</p>}
      </div>

      {failed ? (
        <p className="text-sm text-luna-danger">Không tải được số liệu của mảng này.</p>
      ) : (
        <dl className="flex flex-col divide-y divide-luna-line/60 border-t border-luna-line/60 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start justify-between gap-4 py-2.5 first:pt-3">
              <dt className="min-w-0">
                <span className="text-luna-body">{r.label}</span>
                {r.note && <span className="mt-0.5 block text-xs text-luna-muted">{r.note}</span>}
              </dt>
              <dd className="shrink-0 text-right">{r.value || <span className="luna-num text-luna-muted">–</span>}</dd>
            </div>
          ))}
        </dl>
      )}
      {footer && <div className="mt-auto">{footer}</div>}
    </div>
  )
}
