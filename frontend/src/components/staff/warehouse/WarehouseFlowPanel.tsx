import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import type { InboundListResponse, OutboundListResponse, ReturnListResponse, WarehouseKpis } from '../../../types/warehouse'
import type { AdjustmentList } from '../../../types/inventoryAdjustment'
import { formatCount, formatDong } from '../../../utils/format'
import { STAFF_WAREHOUSE_PATHS } from '../../../utils/staffPaths'

/** undefined: đang tải · null: không tải được */
type Source<T> = T | null | undefined

const WARN = 'text-[#f5b94a]'
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 })
const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
const panel = 'grid grid-cols-1 overflow-hidden rounded-luna border border-luna-line bg-luna-elevated/50 shadow-[0_12px_32px_-8px_rgb(1_10_17/0.65)]'

/** Số chính kèm số phụ nhỏ phía sau, vd. "3 · 1,2%" */
function Pair({ main, extra, className }: { main: ReactNode; extra: ReactNode; className?: string }) {
  return (
    <>
      <Num className={className}>{main}</Num>
      <span className="text-xs text-luna-muted"> · <span className="luna-num">{extra}</span></span>
    </>
  )
}

/**
 * Hai luồng phụ của kho, nằm dưới luồng chính: hàng trả về (đi ngược chiều) và điều chỉnh giá trị tồn kho.
 * Số liệu chuyển từ đầu trang "Hàng trả về" và "Điều chỉnh tồn kho" lên đây.
 */
export function WarehouseSidePanel({
  returns,
  adjustments,
}: {
  returns: Source<Pick<ReturnListResponse, 'counts' | 'summary'>>
  adjustments: Source<Pick<AdjustmentList, 'summary' | 'l2_threshold'>>
}) {
  const rc = returns?.counts
  const rs = returns?.summary
  const mismatch = rs?.seal_mismatch ?? 0
  const as = adjustments?.summary
  const dual = adjustments?.l2_threshold != null
  const rejected = as?.rejected.count ?? 0
  return (
    <section aria-label="Hàng trả về và điều chỉnh tồn kho" className={`${panel} lg:grid-cols-2`}>
      <Stage
        title="Hàng trả về"
        icon="assignment_return"
        to={STAFF_WAREHOUSE_PATHS.returns}
        linkLabel="Mở hàng trả về"
        failed={returns === null}
        arrow={false}
        divider
        hero={{ label: 'Đã tới bưu cục, chờ nhập', value: rc?.AT_HUB, unit: 'kiện', tone: rc?.AT_HUB ? 'cyan' : 'plain' }}
        heroNote="Bưu tá đang mang tới cửa kho"
        rows={[
          { label: 'Đang vận chuyển về kho', value: rc && <Num>{formatCount(rc.IN_TRANSIT ?? 0)}</Num> },
          {
            label: 'Đã nhận & kiểm định hôm nay',
            value: rs && <Pair main={formatCount(rs.completed_today ?? 0)} extra={`TB ${decimal.format(rs.avg_inspect_minutes)} phút`} />,
          },
          {
            label: 'Biên bản sai lệch niêm phong / hiện trạng',
            value: rs && <Pair main={formatCount(mismatch)} extra={percent.format(rs.mismatch_rate)} className={mismatch ? 'text-luna-danger' : undefined} />,
            icon: mismatch ? 'warning' : undefined,
            danger: mismatch > 0,
          },
        ]}
        footnote={mismatch > 0 ? 'Kiện sai lệch bị khoá hoàn tiền, chờ CSKH đối soát.' : undefined}
      />
      <Stage
        title="Điều chỉnh tồn kho"
        icon="tune"
        to={STAFF_WAREHOUSE_PATHS.adjustments}
        linkLabel="Mở điều chỉnh tồn kho"
        failed={adjustments === null}
        arrow={false}
        hero={{ label: dual ? 'Đã duyệt hôm nay' : 'Đã áp dụng hôm nay', value: as?.approved_today.count, unit: 'biến động', tone: 'cyan' }}
        heroNote={as && <>Đã ghi sổ kho <Num className="text-luna-primary">{formatDong(as.approved_today.amount)}</Num></>}
        rows={[
          ...(dual && as
            ? [
                { label: 'Chờ duyệt L1', value: <Pair main={formatCount(as.pending_l1.count)} extra={formatDong(as.pending_l1.amount)} /> },
                { label: 'Cần người duyệt thứ hai', value: <Pair main={formatCount(as.pending_l2.count)} extra={formatDong(as.pending_l2.amount)} className={WARN} /> },
              ]
            : []),
          {
            label: 'Từ chối / cần làm lại',
            value: as && <Pair main={formatCount(rejected)} extra={formatDong(as.rejected.amount)} className={rejected ? 'text-luna-danger' : undefined} />,
            danger: rejected > 0,
          },
        ]}
        footnote={rejected > 0 ? 'Yêu cầu bị từ chối thường do thiếu chứng từ.' : undefined}
      />
    </section>
  )
}

/**
 * Luồng hàng trong ca: Nhập kho → Lưu kho → Xuất kho.
 * Mỗi chặng mở đầu bằng con số cần làm tiếp (kiện chờ tiếp nhận, kiện chờ bàn giao), các số phụ xếp thành danh sách gọn bên dưới.
 */
export function WarehouseFlowPanel({
  kpis,
  inbound,
  outbound,
}: {
  kpis: WarehouseKpis | undefined
  inbound: Source<Pick<InboundListResponse, 'counts' | 'summary'>>
  outbound: Source<Pick<OutboundListResponse, 'counts' | 'summary'>>
}) {
  const ic = inbound?.counts
  const oc = outbound?.counts
  const os = outbound?.summary
  const truck = os?.trucks.find((t) => t.carrier === 'GHN') ?? os?.trucks[0]
  const issues = ic?.ISSUE ?? 0
  const sealPct = os?.seal_ok_percent

  return (
    <section
      aria-label="Luồng hàng trong ca"
      className={`${panel} lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)_minmax(0,1.15fr)]`}
    >
      <Stage
        title="Nhập kho"
        icon="move_to_inbox"
        to={STAFF_WAREHOUSE_PATHS.inbound}
        linkLabel="Mở danh sách nhập kho"
        failed={inbound === null}
        hero={{ label: 'Đã tới kho, chờ tiếp nhận', value: ic?.ARRIVED, unit: 'kiện', tone: ic?.ARRIVED ? 'cyan' : 'plain' }}
        heroNote={
          kpis && (
            <>
              <Num>{kpis.inbound_vip}</Num> ký gửi VIP · <Num>{kpis.inbound_returns}</Num> hàng hoàn
            </>
          )
        }
        rows={[
          { label: 'Đang vận chuyển đến', value: ic && <Num>{formatCount(ic.IN_TRANSIT)}</Num> },
          { label: 'Đã kiểm & nhập kho', value: ic && <Num>{formatCount(ic.RECEIVED)}</Num> },
          {
            label: 'Báo cáo sai lệch, seal hỏng',
            value: ic && <Num className={issues ? 'text-luna-danger' : undefined}>{formatCount(issues)}</Num>,
            icon: issues ? 'report' : undefined,
            danger: issues > 0,
          },
          { label: 'Giá trị tạm tính chờ xử lý', value: inbound && <Num>{formatDong(inbound.summary.pending_value)}</Num> },
        ]}
      />
      <Stage
        title="Lưu kho"
        icon="inventory_2"
        to={STAFF_WAREHOUSE_PATHS.adjustments}
        linkLabel="Mở điều chỉnh tồn kho"
        hero={{ label: 'Hiện vật đang lưu', value: kpis?.stored_items, unit: 'hiện vật', tone: 'plain' }}
        heroNote={kpis && <>Bảo hiểm <Num>{formatDong(kpis.insured_value)}</Num></>}
        footer={kpis && <ShiftProgress done={kpis.done_today} target={kpis.daily_target} />}
      />
      <Stage
        title="Xuất kho"
        icon="local_shipping"
        to={STAFF_WAREHOUSE_PATHS.outbound}
        linkLabel="Mở xuất kho & bàn giao"
        failed={outbound === null}
        last
        hero={{ label: 'Đã niêm phong, chờ bàn giao', value: oc?.READY, unit: 'kiện', tone: oc?.READY ? 'warn' : 'plain' }}
        heroNote={
          truck && (
            <span className={truck.eta_minutes <= 15 ? 'text-luna-danger' : undefined}>
              Xe {truck.carrier === 'GHN' ? 'GHN' : 'Luna Cyana'} đến sau <Num>{truck.eta_minutes}</Num> phút
            </span>
          )
        }
        rows={[
          { label: 'Đang đóng gói & kẹp chì', value: oc && <Num>{formatCount(oc.PACKING)}</Num> },
          {
            label: 'Seal đã đối chiếu',
            value: sealPct != null && <Num className={sealPct === 100 ? 'text-luna-success' : WARN}>{sealPct}%</Num>,
            icon: sealPct != null && sealPct < 100 ? 'gpp_maybe' : undefined,
          },
          { label: 'Đã bàn giao', value: oc && <Num>{formatCount(oc.HANDED_OVER)}</Num> },
        ]}
      />
    </section>
  )
}

function Num({ children, className = 'text-luna-text' }: { children: ReactNode; className?: string }) {
  return <span className={`luna-num font-semibold ${className}`}>{children}</span>
}

const HERO_TONE = { plain: 'text-luna-text', cyan: 'text-luna-primary', warn: WARN }

function Stage({
  title,
  icon,
  to,
  linkLabel,
  hero,
  heroNote,
  rows,
  footer,
  footnote,
  failed = false,
  last = false,
  arrow = !last,
  divider = !last,
}: {
  title: string
  icon: string
  to: string
  linkLabel: string
  hero: { label: string; value: number | undefined; unit: string; tone: keyof typeof HERO_TONE }
  heroNote?: ReactNode
  rows?: { label: string; value: ReactNode; icon?: string; danger?: boolean }[]
  /** Thay cho danh sách số phụ */
  footer?: ReactNode
  /** Một dòng giải thích dưới danh sách */
  footnote?: string
  failed?: boolean
  last?: boolean
  /** Mũi tên nối sang chặng sau (chỉ có ở luồng chính) */
  arrow?: boolean
  /** Đường kẻ ngăn với cột bên phải */
  divider?: boolean
}) {
  return (
    <div className={`relative flex min-w-0 flex-col gap-5 p-5 sm:p-6 ${divider ? 'border-b border-luna-line lg:border-b-0 lg:border-r' : ''}`}>
      {/* Mũi tên nối sang chặng sau: chỉ chiều đi của hàng, không phải nút */}
      {arrow && (
        <span aria-hidden className="absolute -right-3 top-1/2 z-10 -translate-y-1/2 hidden size-6 place-items-center rounded-full border border-luna-line bg-luna-bg text-luna-muted lg:grid">
          <Icon name="chevron_right" className="text-base" />
        </span>
      )}
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-luna-text">
          <Icon name={icon} className="text-lg text-luna-primary" />
          {title}
        </h3>
        <Link to={to} aria-label={linkLabel} className="inline-flex items-center gap-0.5 rounded text-xs font-semibold text-luna-primary hover:underline">
          Mở <Icon name="arrow_forward" className="text-sm" />
        </Link>
      </div>

      {failed ? (
        <p className="text-sm text-luna-danger">Không tải được số liệu chặng này.</p>
      ) : (
        <>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-luna-body">{hero.label}</p>
            <p className="mt-1.5 flex items-baseline gap-2">
              <span className={`luna-num text-[2rem] font-bold leading-none tracking-tight ${HERO_TONE[hero.tone]}`}>
                {hero.value == null ? '–' : formatCount(hero.value)}
              </span>
              <span className="text-sm font-medium text-luna-body">{hero.unit}</span>
            </p>
            {heroNote && <p className="mt-2 text-xs text-luna-body">{heroNote}</p>}
          </div>

          {footer && <div className="mt-auto border-t border-luna-line/60 pt-3">{footer}</div>}
          {rows && <dl className="mt-auto flex flex-col divide-y divide-luna-line/60 border-t border-luna-line/60 text-sm">
            {rows.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-3 py-2 first:pt-3 last:pb-0">
                <dt className={`flex min-w-0 items-center gap-1.5 ${r.danger ? 'text-luna-danger' : 'text-luna-body'}`}>
                  {r.icon && <Icon name={r.icon} className="text-base" />}
                  <span className="truncate">{r.label}</span>
                </dt>
                <dd className="shrink-0 text-right">{r.value || <span className="luna-num text-luna-muted">–</span>}</dd>
              </div>
            ))}
          </dl>}
          {footnote && <p className="-mt-2 text-xs text-luna-muted">{footnote}</p>}
        </>
      )}
    </div>
  )
}

/** Tiến độ chỉ tiêu ca trực: số đơn kho đã hoàn tất (nhập + xuất) so với mốc của ca */
function ShiftProgress({ done, target }: { done: number; target: number }) {
  const pct = target > 0 ? Math.round((done / target) * 100) : 0
  const met = done >= target
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-luna-body">Hoàn tất trong ca</span>
        <span>
          <Num className={met ? 'text-luna-success' : 'text-luna-text'}>{formatCount(done)}</Num>
          <span className="luna-num text-luna-body"> / {formatCount(target)} đơn</span>
        </span>
      </div>
      <div
        role="meter"
        aria-label="Tiến độ chỉ tiêu ca trực"
        aria-valuenow={Math.min(pct, 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5"
      >
        <div className={`h-full rounded-full ${met ? 'bg-luna-success' : 'bg-luna-primary'}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-luna-body">
        <span className="luna-num">{pct}%</span> chỉ tiêu{met ? ' · đã đạt' : ''}
      </p>
    </div>
  )
}
