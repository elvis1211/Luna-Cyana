import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Pagination } from '../../components/common/Pagination'
import { AuditActionPill } from '../../components/admin/staffAdminUi'
import { TARGET_LABEL, VALUE_LABEL, adminCard, staffName } from '../../components/admin/staffAdminConfig'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService, listAllStaff } from '../../services/adminStaffService'
import type { AdminStaff, AuditLog, AuditLogList } from '../../types/adminStaff'
import { formatViDateTime, formatVnd } from '../../utils/format'

const PAGE_SIZE = 15

type FieldKind = 'text' | 'money'

/**
 * Chỉ hiện các trường người dùng thấy trên web, theo thứ tự này. Mã bản ghi (product_id, assignee_id…),
 * trường kỹ thuật (lease_expires_at, revision_*…) và trường lạ backend thêm sau đều bị ẩn.
 */
const FIELDS: [key: string, label: string, kind?: FieldKind][] = [
  ['product_name', 'Tên sản phẩm'], // không đổi thì đã hiện làm tiêu đề dòng
  ['status', 'Trạng thái'],
  ['review_status', 'Trạng thái duyệt'],
  ['reject_reason', 'Lý do từ chối'],
  ['price', 'Giá', 'money'],
  ['total_quantity', 'Số lượng'],
  ['category_name', 'Danh mục'],
  ['product_branch', 'Thương hiệu'],
  ['product_condition', 'Tình trạng'],
  ['sales_channel', 'Kênh bán'],
  ['serial_number', 'Số serial'],
  ['description', 'Mô tả'],
  ['queue', 'Hàng đợi'],
  ['assignee', 'Người xử lý'],
  ['staff_groups', 'Nhóm'],
  ['decision', 'Quyết định'],
  ['revision_status', 'Trạng thái bản sửa'],
  ['allocation_status', 'Trạng thái phân bổ'],
  ['event', 'Sự kiện vận chuyển'],
  ['starts_at', 'Bắt đầu'],
  ['ends_at', 'Kết thúc'],
  ['start_price', 'Giá khởi điểm', 'money'],
  ['opening_bid', 'Giá mở phiên', 'money'],
  ['reserve_price', 'Giá sàn', 'money'],
  ['buy_now_price', 'Giá Mua ngay', 'money'],
  ['bid_increment', 'Bước giá', 'money'],
  ['estimate_low', 'Ước tính thấp', 'money'],
  ['estimate_high', 'Ước tính cao', 'money'],
  ['market_value_tier', 'Bậc giá trị'],
  ['service_fee', 'Phí dịch vụ', 'money'],
  ['fee_refund', 'Phí hoàn lại', 'money'],
  ['measured_weight_kg', 'Khối lượng đo (kg)'],
  ['slot_code', 'Ô kệ'],
  ['location_id', 'Vị trí lưu kho'],
  ['weight_kg', 'Cân nặng (kg)'],
  ['damage_cause', 'Nguyên nhân hư hỏng'],
  ['return_shipping_payer', 'Bên trả phí gửi trả'],
  ['amount', 'Số tiền', 'money'],
  ['received_amount', 'Số tiền nhận', 'money'],
  ['net_amount', 'Số tiền thực nhận', 'money'],
  ['seller_share', 'Phần người bán', 'money'],
  ['platform_share', 'Phần nền tảng', 'money'],
  ['deposit', 'Tiền cọc', 'money'],
  ['deposit_status', 'Trạng thái cọc'],
  ['settlement_status', 'Trạng thái tất toán'],
  ['penalty_points', 'Điểm uy tín bị trừ'],
  ['released_by', 'Người trả task'],
  ['triggered_by', 'Kích hoạt bởi'],
]

/** Giá trị riêng của nhật ký, bổ sung cho VALUE_LABEL dùng chung */
const EXTRA_VALUE_LABEL: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  DIRECT_SALE: 'Bán trực tiếp',
  CONSIGNMENT: 'Ký gửi đấu giá',
  HELD: 'Đang giữ',
  LOCKED: 'Đang khoá',
  REFUNDED: 'Đã hoàn',
  FORFEITED: 'Bị tịch thu',
  NOT_COMPLETED: 'Chưa hoàn tất',
  COMPLETED: 'Đã hoàn tất',
}

const label = (v: string) => VALUE_LABEL[v] ?? EXTRA_VALUE_LABEL[v] ?? v

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function show(value: unknown, kind: FieldKind = 'text') {
  if (value === null || value === undefined || value === '') return '—'
  if (kind === 'money' && Number.isFinite(Number(value))) return formatVnd(Number(value))
  if (typeof value === 'string' && ISO_DATE.test(value)) return formatViDateTime(value)
  if (typeof value === 'boolean') return value ? 'Có' : 'Không'
  if (Array.isArray(value)) return value.map((v) => label(String(v))).join(', ')
  if (typeof value === 'string') return label(value)
  if (typeof value === 'object') {
    const named = value as { full_name?: unknown; user_name?: unknown }
    return String(named.full_name || named.user_name || '—')
  }
  return String(value)
}

/** Trường mà nhãn thao tác đã nói lên (vd "Nhận task" = Đang chờ nhận → Đang xử lý), không lặp lại bên dưới */
const IMPLIED_BY_ACTION: Record<string, string[]> = {
  TASK_CLAIMED: ['status'],
  TASK_RELEASED: ['status'],
  TASK_LEASE_EXPIRED: ['status'],
  PREMIUM_CHECK_MATCH: ['decision'],
  PREMIUM_CHECK_ADJUST: ['decision'],
  PREMIUM_CHECK_WITHDRAW: ['decision'],
  PRODUCT_APPROVED: ['review_status'],
  PRODUCT_REJECTED: ['review_status'],
  STAFF_GROUPS_CHANGED: [],
}

/** Lý do hệ thống ghi bằng tiếng Anh */
const REASON_LABEL: Record<string, string> = {
  'Released by assignee': 'Nhân viên tự trả task',
  'Lease expired': 'Hết thời gian giữ task',
  PAYMENT_TIMEOUT: 'Người thắng quá hạn thanh toán',
}

const empty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)

function Changes({ log }: { log: AuditLog }) {
  const before = log.before_data ?? null
  const after = log.after_data ?? {}
  // Có ở cả trước và sau: chỉ hiện khi giá trị đổi. Chỉ có ở sau: hiện khi có giá trị. Chỉ có ở trước: bỏ qua.
  const implied = IMPLIED_BY_ACTION[log.action] ?? []
  const rows = FIELDS.filter(([key]) => {
    if (!(key in after) || implied.includes(key)) return false
    // Lý do từ chối đã hiện ở dòng "Lý do" phía trên
    if (key === 'reject_reason' && log.reason && String(after[key] ?? '').trim() === log.reason.trim()) return false
    if (!before || !(key in before)) return !empty(after[key])
    return JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null)
  })
  if (rows.length === 0) return null
  return (
    <dl className="mt-2 flex flex-col gap-1 text-xs">
      {rows.map(([key, name, kind]) => (
        <div key={key} className="flex flex-wrap items-center gap-x-2">
          <dt className="text-luna-muted">{name}:</dt>
          <dd className="flex flex-wrap items-center gap-1.5 text-luna-text">
            {before && key in before && (
              <>
                <span className="text-luna-muted line-through decoration-luna-muted">{show(before[key], kind)}</span>
                <Icon name="arrow_forward" className="text-xs! text-luna-muted" />
              </>
            )}
            <span>{show(after[key], kind)}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Nhật ký thao tác của nhân viên và hệ thống (chỉ đọc, không sửa hay xoá được). */
export function AdminAuditLogPage() {
  const [params, setParams] = useSearchParams()
  const actorId = params.get('actor') ?? ''
  const targetType = params.get('target') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [data, setData] = useState<AuditLogList | null>(null)
  const [staff, setStaff] = useState<AdminStaff[]>([])
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    listAllStaff()
      .then(setStaff)
      .catch(() => setStaff([]))
  }, [])

  useEffect(() => {
    let active = true
    adminStaffService
      .listAuditLogs({ actor_id: actorId || undefined, target_type: targetType || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [actorId, targetType, page, tick])

  function update(next: Record<string, string | undefined>) {
    const sp = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    setParams(sp)
  }

  const selectCls =
    'h-10 rounded-lg border border-white/5 bg-luna-bg px-3 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none [color-scheme:dark]'

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Nhật ký hoạt động</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-luna-body">
          Ai đã làm gì, lúc nào. Nhật ký chỉ được ghi thêm, không sửa hay xoá được.
        </p>
      </header>

      <section className={`${adminCard} flex min-w-0 flex-col gap-6 p-6 sm:p-8`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-luna-body sm:w-64">
            Người thực hiện
            <select value={actorId} onChange={(e) => update({ actor: e.target.value || undefined, page: undefined })} className={selectCls}>
              <option value="">Tất cả</option>
              {staff.map((s) => (
                <option key={s.user_id} value={s.user_id}>
                  {staffName(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-luna-body sm:w-56">
            Đối tượng
            <select value={targetType} onChange={(e) => update({ target: e.target.value || undefined, page: undefined })} className={selectCls}>
              <option value="">Tất cả</option>
              {Object.entries(TARGET_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <p role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
            Không tải được nhật ký. {error}
            <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
              Thử lại
            </button>
          </p>
        )}

        {!data && !error && (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
            ))}
          </div>
        )}

        {data && data.data.length === 0 && (
          <p className="flex flex-col items-center gap-2 py-12 text-center text-sm text-luna-muted">
            <Icon name="manage_search" className="text-3xl text-luna-muted" />
            Không có bản ghi nào khớp bộ lọc.
          </p>
        )}

        {data && data.data.length > 0 && (
          <ol className="flex flex-col border-t border-white/5">
            {data.data.map((log) => {
              const named = log.after_data?.title ?? log.after_data?.product_name ?? log.before_data?.product_name
              const title = typeof named === 'string' && named ? named : null
              return (
                <li key={log.audit_id} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-b-0 md:flex-row md:gap-6">
                  <time dateTime={log.created_at} className="shrink-0 luna-num text-xs text-luna-muted md:w-36 md:pt-1">
                    {formatViDateTime(log.created_at)}
                  </time>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AuditActionPill action={log.action} />
                      <span className="text-sm text-luna-muted">{TARGET_LABEL[log.target_type] ?? 'Đối tượng khác'}</span>
                    </div>
                    {title && <p className="mt-2 text-base font-medium text-luna-text">{title}</p>}
                    {log.reason && (
                      <p className="mt-1 text-sm text-luna-body">
                        <span className="text-luna-muted">Lý do:</span> {REASON_LABEL[log.reason] ?? log.reason}
                      </p>
                    )}
                    <Changes log={log} />
                  </div>
                  <p className="shrink-0 text-sm text-luna-body md:w-40 md:text-right">{log.actor.user_name}</p>
                </li>
              )
            })}
          </ol>
        )}

        {data && <Pagination page={data.pagination.page} totalPages={data.pagination.total_pages} onChange={(p) => update({ page: String(p) })} />}
      </section>
    </div>
  )
}
