import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import { Pagination } from '../components/common/Pagination'
import { AuditActionPill } from '../components/admin/staffAdminUi'
import { TARGET_LABEL, VALUE_LABEL, adminCard, staffName } from '../components/admin/staffAdminConfig'
import { getErrorMessage } from '../services/apiError'
import { adminStaffService } from '../services/adminStaffService'
import type { AdminStaff, AuditLog, AuditLogList } from '../types/adminStaff'
import { formatViDateTime } from '../utils/format'

const PAGE_SIZE = 15

/** Các trường nội bộ (mã bản ghi, tiêu đề hiển thị) không đưa vào phần so sánh trước / sau */
const HIDDEN_KEYS = new Set(['title'])
const FIELD_LABEL: Record<string, string> = {
  status: 'Trạng thái',
  review_status: 'Trạng thái duyệt',
  assignee: 'Người xử lý',
  staff_groups: 'Nhóm',
}

function show(value: unknown) {
  if (value === null || value === undefined) return '—'
  if (Array.isArray(value)) return value.map((v) => VALUE_LABEL[String(v)] ?? String(v)).join(', ')
  if (typeof value === 'string') return VALUE_LABEL[value] ?? value
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function Changes({ log }: { log: AuditLog }) {
  const keys = [...new Set([...Object.keys(log.before_data ?? {}), ...Object.keys(log.after_data ?? {})])].filter((k) => !HIDDEN_KEYS.has(k))
  if (keys.length === 0) return null
  return (
    <dl className="mt-2 flex flex-col gap-1 text-xs">
      {keys.map((key) => (
        <div key={key} className="flex flex-wrap items-center gap-x-2">
          <dt className="text-stone-400">{FIELD_LABEL[key] ?? key}:</dt>
          <dd className="flex flex-wrap items-center gap-1.5 text-stone-200">
            {log.before_data && key in log.before_data && (
              <>
                <span className="text-stone-400 line-through decoration-stone-500">{show(log.before_data[key])}</span>
                <Icon name="arrow_forward" className="text-xs! text-stone-500" />
              </>
            )}
            <span>{show(log.after_data?.[key])}</span>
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
    adminStaffService
      .listStaff({ size: 200 })
      .then((res) => setStaff(res.data))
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
    'h-10 rounded-lg border border-white/5 bg-[#03111c] px-3 text-sm text-stone-100 focus:border-amber-300/60 focus:outline-none [color-scheme:dark]'

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-stone-50 sm:text-[2.5rem]">Nhật ký hoạt động</h1>
        <p className="mt-1 max-w-2xl text-base text-stone-300">
          Ai đã làm gì, lúc nào. Nhật ký chỉ được ghi thêm, không sửa hay xoá được.
        </p>
      </header>

      <section className={`${adminCard} flex min-w-0 flex-col gap-6 p-6 sm:p-8`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-stone-300 sm:w-64">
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
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-stone-300 sm:w-56">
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
          <p role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-400/40 bg-red-900/70 px-4 py-3 text-sm text-red-300">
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
          <p className="flex flex-col items-center gap-2 py-12 text-center text-sm text-stone-400">
            <Icon name="manage_search" className="text-3xl text-stone-500" />
            Không có bản ghi nào khớp bộ lọc.
          </p>
        )}

        {data && data.data.length > 0 && (
          <ol className="flex flex-col border-t border-white/5">
            {data.data.map((log) => {
              const title = typeof log.after_data?.title === 'string' ? log.after_data.title : null
              return (
                <li key={log.audit_id} className="flex flex-col gap-3 border-b border-white/5 py-4 last:border-b-0 md:flex-row md:gap-6">
                  <time dateTime={log.created_at} className="shrink-0 font-mono text-xs text-stone-400 md:w-36 md:pt-1">
                    {formatViDateTime(log.created_at)}
                  </time>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <AuditActionPill action={log.action} />
                      <span className="text-sm text-stone-400">{TARGET_LABEL[log.target_type] ?? log.target_type}</span>
                    </div>
                    {title && <p className="mt-2 text-base font-medium text-stone-50">{title}</p>}
                    {log.reason && (
                      <p className="mt-1 text-sm text-stone-300">
                        <span className="text-stone-400">Lý do:</span> {log.reason}
                      </p>
                    )}
                    <Changes log={log} />
                  </div>
                  <p className="shrink-0 text-sm text-stone-300 md:w-40 md:text-right">{log.actor.user_name}</p>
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
