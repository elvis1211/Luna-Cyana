import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { AuditActionPill } from '../../components/admin/staffAdminUi'
import { GROUP_ORDER, TARGET_LABEL, isTaskStale, timeAgo } from '../../components/admin/staffAdminConfig'
import { CANCEL_REASONS } from '../../components/staff/auction/monitorConfig'
import { useNow } from '../../hooks/useNow'
import { adminStaffService } from '../../services/adminStaffService'
import { interventionService } from '../../services/interventionService'
import { webhookService } from '../../services/webhookService'
import type { AdminTask, AuditLog, QueueSummary } from '../../types/adminStaff'
import type { CancelEscalation, InterventionSummary } from '../../types/intervention'
import type { WebhookSummary } from '../../types/webhook'
import { formatCount, formatDong, formatRate } from '../../utils/format'
import { ADMIN_PATHS } from '../../utils/adminPaths'

const POLL_MS = 60_000
const PENDING_PREVIEW = 4
const clock = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const reasonLabel = (code: CancelEscalation['reason_code']) => CANCEL_REASONS.find((r) => r.value === code)?.label ?? code

/** undefined: đang tải · null: không tải được */
type Source<T> = T | null | undefined

interface Overview {
  interventions: Source<{ summary: InterventionSummary; pending: CancelEscalation[] }>
  webhooks: Source<WebhookSummary>
  queues: Source<{ summary: QueueSummary[]; stale: number }>
  audits: Source<AuditLog[]>
  syncedAt: number
}

async function loadOverview(now: number): Promise<Overview> {
  const [interventions, webhooks, queues, audits] = await Promise.allSettled([
    Promise.all([interventionService.getInterventionSummary(), interventionService.listCancelEscalations('PENDING')]),
    webhookService.getWebhookSummary(),
    Promise.all([
      adminStaffService.getQueueSummary(),
      Promise.all(GROUP_ORDER.map((queue) => adminStaffService.listTasks({ queue, status: 'IN_PROGRESS', size: 50 }))),
    ]),
    adminStaffService.listAuditLogs({ size: 6 }),
  ])
  const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : null)
  const iv = ok(interventions)
  const qs = ok(queues)
  const au = ok(audits)
  return {
    interventions: iv && { summary: iv[0], pending: [...iv[1].data].sort((a, b) => a.requested_at.localeCompare(b.requested_at)) },
    webhooks: ok(webhooks),
    queues: qs && {
      summary: qs[0].queues,
      stale: qs[1].flatMap((p) => p.data).filter((t: AdminTask) => isTaskStale(t, now)).length,
    },
    audits: au && au.data,
    syncedAt: Date.now(),
  }
}

/**
 * Bảng điều khiển Admin: tình trạng hệ thống ở một chỗ — duyệt huỷ phiên, webhook thanh toán/vận chuyển,
 * sức khoẻ hàng đợi task (chi tiết ở "Điều phối task") và hoạt động gần đây.
 */
export function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [tick, setTick] = useState(0)
  const now = useNow(30_000)
  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let active = true
    void loadOverview(Date.now()).then((next) => active && setData(next))
    return () => {
      active = false
    }
  }, [tick])

  useEffect(() => {
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [reload])

  const iv = data?.interventions
  const wh = data?.webhooks
  const qs = data?.queues
  const pending = iv?.pending ?? []
  const refundTotal = pending.reduce((sum, p) => sum + p.deposit_refund_total, 0)
  const biddersTotal = pending.reduce((sum, p) => sum + p.bidder_count, 0)
  const openTotal = qs?.summary.reduce((sum, q) => sum + q.open, 0)
  const inProgressTotal = qs?.summary.reduce((sum, q) => sum + q.in_progress, 0)

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Bảng điều khiển</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-luna-body">
            Tình trạng duyệt huỷ phiên, webhook thanh toán và vận chuyển, cùng sức khoẻ hàng đợi task của 5 nhóm nhân viên.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm text-luna-body">
          <span>
            Đồng bộ lúc <time className="luna-num font-semibold text-luna-text">{data ? clock.format(data.syncedAt) : '--:--:--'}</time>
          </span>
          <button
            type="button"
            onClick={reload}
            aria-label="Làm mới số liệu"
            title="Làm mới"
            className="grid size-9 place-items-center rounded-md border border-luna-line text-luna-body transition-colors hover:border-luna-primary/40 hover:text-luna-primary"
          >
            <Icon name="refresh" className="text-lg" />
          </button>
        </div>
      </header>

      {/* Sức khoẻ hàng đợi: chỉ là một dòng tóm tắt, làm việc với task ở "Điều phối task" */}
      <Link
        to={ADMIN_PATHS.tasks}
        className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg border px-5 py-3 text-sm transition-colors ${
          qs?.stale ? 'border-luna-danger/40 bg-luna-danger-fill/30 hover:border-luna-danger/60' : 'border-luna-line bg-luna-elevated/40 hover:border-luna-primary/30'
        }`}
      >
        <span className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-luna-body">Hàng đợi task</span>
          {qs === null ? (
            <span className="text-luna-danger">Không tải được số liệu hàng đợi</span>
          ) : (
            <>
              <span className="text-luna-body">
                <Num>{openTotal == null ? '–' : formatCount(openTotal)}</Num> chờ nhận
              </span>
              <span className="text-luna-body">
                <Num>{inProgressTotal == null ? '–' : formatCount(inProgressTotal)}</Num> đang xử lý
              </span>
              <span className={qs?.stale ? 'text-luna-danger' : 'text-luna-body'}>
                <Num className={qs?.stale ? 'text-luna-danger' : 'text-luna-text'}>{qs ? formatCount(qs.stale) : '–'}</Num> giữ quá hạn
              </span>
            </>
          )}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-luna-primary">
          Điều phối task <Icon name="arrow_forward" className="text-base" />
        </span>
      </Link>

      {/* Hai mảng cần Admin quyết: huỷ phiên vượt ngưỡng và webhook lỗi */}
      <section aria-label="Tình trạng hệ thống" className="grid grid-cols-1 overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40 lg:grid-cols-2">
        <Group
          title="Duyệt huỷ phiên"
          to={ADMIN_PATHS.interventions}
          linkLabel="Mở trang duyệt huỷ phiên"
          failed={iv === null}
          heroLabel="Đề nghị huỷ chờ duyệt"
          heroValue={iv?.summary.pending_cancellations}
          heroTone={iv?.summary.pending_cancellations ? 'text-luna-danger' : 'text-luna-text'}
          heroUnit="phiên"
          heroNote="Reserve từ 50 triệu: Staff không tự huỷ, phải chờ Admin duyệt."
          rows={[
            { label: 'Tiền cọc sẽ hoàn nếu duyệt', value: iv && <Num>{formatDong(refundTotal)}</Num> },
            { label: 'Người đặt giá bị ảnh hưởng', value: iv && <Num>{formatCount(biddersTotal)}</Num> },
            { label: 'Đã can thiệp trong tháng', value: iv && <Num>{formatCount(iv.summary.interventions_this_month)}</Num> },
          ]}
        />
        <Group
          title="Webhook 24 giờ qua"
          to={`${ADMIN_PATHS.webhooks}?result=FAILED`}
          linkLabel="Mở các sự kiện webhook lỗi"
          failed={wh === null}
          last
          heroLabel="Sự kiện lỗi cần phát lại"
          heroValue={wh?.failed}
          heroTone={wh?.failed ? 'text-luna-danger' : 'text-luna-text'}
          heroUnit="sự kiện"
          heroNote={
            wh && (
              <>
                <Num>{formatCount(wh.failed_by_source.VNPAY)}</Num> VNPAY · <Num>{formatCount(wh.failed_by_source.GHN)}</Num> GHN
              </>
            )
          }
          rows={[
            {
              label: 'Tổng sự kiện',
              value: wh && <Num>{formatCount(wh.total_24h)}</Num>,
              note: wh && (
                <>
                  <span className={wh.change_rate >= 0 ? 'text-luna-success' : 'text-luna-danger'}>
                    {wh.change_rate >= 0 ? '+' : '−'}
                    {formatRate(Math.abs(wh.change_rate))}
                  </span>{' '}
                  so với 24 giờ trước · đỉnh <span className="luna-num">{wh.peak_per_minute}</span>/phút
                </>
              ),
            },
            {
              label: 'Xác thực chữ ký',
              value: wh && <Num>{formatRate(wh.verified_rate)}</Num>,
              note: wh && (
                <span className={wh.signature_mismatch ? 'text-luna-danger' : undefined}>
                  <span className="luna-num">{formatCount(wh.signature_mismatch)}</span> sai chữ ký
                </span>
              ),
            },
            { label: 'Chặn trùng lặp', value: wh && <Num>{formatCount(wh.deduped)}</Num>, note: 'Idempotency key, không cộng tiền hai lần' },
          ]}
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="pending-title" className="overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40">
          <div className="flex items-center justify-between gap-3 border-b border-luna-line px-5 py-4">
            <div>
              <h2 id="pending-title" className="text-xl font-semibold text-luna-text">Đề nghị huỷ đang chờ</h2>
              <p className="mt-1 text-sm text-luna-body">Cũ nhất lên trước. Phiên vẫn chạy trong lúc chờ Admin quyết định.</p>
            </div>
            <Link to={ADMIN_PATHS.interventions} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">
              Xử lý <Icon name="arrow_forward" className="text-base" />
            </Link>
          </div>
          {iv === undefined && <div className="h-40 animate-pulse bg-white/[0.02]" />}
          {iv === null && <p className="px-5 py-8 text-sm text-luna-danger">Không tải được danh sách đề nghị huỷ.</p>}
          {iv && pending.length === 0 && <p className="px-5 py-10 text-center text-sm text-luna-body">Không có đề nghị huỷ nào chờ duyệt.</p>}
          {iv && pending.length > 0 && (
            <ul className="divide-y divide-luna-line">
              {pending.slice(0, PENDING_PREVIEW).map((p) => (
                <li key={p.escalation_id}>
                  <Link
                    to={ADMIN_PATHS.interventions}
                    className="grid grid-cols-1 gap-2 px-5 py-3.5 transition-colors hover:bg-white/[0.02] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-luna-text">{p.product_name}</span>
                      <span className="mt-0.5 block truncate text-xs text-luna-body">
                        {reasonLabel(p.reason_code)} · {p.requested_by.full_name} · {timeAgo(p.requested_at, now)}
                      </span>
                    </span>
                    <span className="flex gap-6 text-right text-xs text-luna-body">
                      <span>
                        Reserve
                        <span className="luna-num block text-sm font-semibold text-luna-text">{p.reserve_price != null ? formatDong(p.reserve_price) : '—'}</span>
                      </span>
                      <span>
                        Cọc hoàn
                        <span className="luna-num block text-sm font-semibold text-luna-text">{formatDong(p.deposit_refund_total)}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {pending.length > PENDING_PREVIEW && (
            <p className="border-t border-luna-line px-5 py-3 text-sm text-luna-body">
              Còn <span className="luna-num font-semibold text-luna-text">{pending.length - PENDING_PREVIEW}</span> đề nghị khác ở trang Duyệt huỷ phiên.
            </p>
          )}
        </section>

        <section aria-labelledby="activity-title" className="overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40">
          <div className="flex items-center justify-between gap-3 border-b border-luna-line px-5 py-4">
            <h2 id="activity-title" className="text-xl font-semibold text-luna-text">Hoạt động gần đây</h2>
            <Link to={ADMIN_PATHS.auditLogs} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-luna-primary hover:underline">
              Nhật ký <Icon name="arrow_forward" className="text-base" />
            </Link>
          </div>
          {data?.audits === undefined && <div className="h-40 animate-pulse bg-white/[0.02]" />}
          {data?.audits === null && <p className="px-5 py-8 text-sm text-luna-danger">Không tải được nhật ký.</p>}
          {data?.audits?.length === 0 && <p className="px-5 py-10 text-center text-sm text-luna-body">Chưa có hoạt động nào.</p>}
          <ul className="divide-y divide-luna-line">
            {data?.audits?.map((log) => {
              const title = typeof log.after_data?.title === 'string' ? log.after_data.title : TARGET_LABEL[log.target_type] ?? log.target_type
              return (
                <li key={log.audit_id} className="flex flex-col gap-1 px-5 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <AuditActionPill action={log.action} />
                    <time dateTime={log.created_at} className="shrink-0 text-xs text-luna-muted">
                      {timeAgo(log.created_at, now)}
                    </time>
                  </div>
                  <p className="line-clamp-1 text-sm font-medium text-luna-text">{title}</p>
                  <p className="text-xs text-luna-body">bởi {log.actor.user_name}</p>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}

function Num({ children, className = 'text-luna-text' }: { children: ReactNode; className?: string }) {
  return <span className={`luna-num font-semibold ${className}`}>{children}</span>
}

function Group({
  title,
  to,
  linkLabel,
  heroLabel,
  heroValue,
  heroUnit,
  heroTone,
  heroNote,
  rows,
  failed = false,
  last = false,
}: {
  title: string
  to: string
  linkLabel: string
  heroLabel: string
  heroValue: number | undefined
  heroUnit: string
  heroTone: string
  heroNote?: ReactNode
  rows: { label: string; value: ReactNode; note?: ReactNode }[]
  failed?: boolean
  last?: boolean
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-5 p-5 sm:p-6 ${last ? '' : 'border-b border-luna-line lg:border-b-0 lg:border-r'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-luna-text">{title}</h2>
        <Link to={to} aria-label={linkLabel} className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-luna-primary hover:underline">
          Mở <Icon name="arrow_forward" className="text-sm" />
        </Link>
      </div>
      {failed ? (
        <p className="text-sm text-luna-danger">Không tải được số liệu của mảng này.</p>
      ) : (
        <>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-luna-body">{heroLabel}</p>
            <p className="mt-1.5 flex items-baseline gap-2">
              <span className={`luna-num text-[2rem] font-bold leading-none tracking-tight ${heroTone}`}>{heroValue == null ? '–' : formatCount(heroValue)}</span>
              <span className="text-sm font-medium text-luna-body">{heroUnit}</span>
            </p>
            {heroNote && <p className="mt-2 text-xs text-luna-body">{heroNote}</p>}
          </div>
          <dl className="mt-auto flex flex-col divide-y divide-luna-line/60 border-t border-luna-line/60 text-sm">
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
        </>
      )}
    </div>
  )
}
