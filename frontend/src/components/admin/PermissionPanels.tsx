// Các khối giao diện của trang Phân quyền truy cập (Luna Cyana). Trang chỉ xem (đặc tả v0.8, quyết định 23).
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import type { AdminStaff } from '../../types/adminStaff'
import type { GroupPolicy, GroupPolicyUpdate, PermissionScope, PolicyGroup, WarehouseScope } from '../../types/permission'
import { ADMIN_PATHS } from '../../utils/adminPaths'
import { LEASE_HOURS, PERMISSIONS, PERMISSION_BY_CODE, POLICY_META, POLICY_ORDER, defaultPolicy, isGranted, ownsPermission } from './permissionCatalog'
import type { PermissionDef, PermissionSection } from './permissionCatalog'
import { staffName } from './staffAdminConfig'

const SECTIONS: { id: PermissionSection; title: string }[] = [
  { id: 'QUEUE', title: 'Hàng đợi & quy trình xử lý' },
  { id: 'LOOKUP', title: 'Tra cứu & báo cáo' },
  { id: 'ADMIN', title: 'Quyền chỉ Admin' },
]

/** Quyền nhạy cảm của nhóm khác, hiện dạng khoá để Admin thấy ranh giới */
const FOREIGN_SHOWN = ['REPORT.REVENUE.VIEW', 'PAYOUT.VIEW']

const SCOPE_LABEL: Record<PermissionScope, string> = { ASSIGNED: 'Việc được giao', ALL: 'Toàn sàn' }
const WAREHOUSE_LABEL: Record<WarehouseScope, string> = { ALL: 'Kho Bày Bán & Kho Ký Gửi', DIRECT_SALE: 'Chỉ Kho Bày Bán', CONSIGNMENT: 'Chỉ Kho Ký Gửi' }

const groupCode = (g: PolicyGroup) => (g === 'ADMIN' ? 'ADMIN' : g)

function ownerLabel(def: PermissionDef) {
  if (def.owners === 'ALL') return 'Mọi nhóm'
  if (def.owners.length === 0) return 'Chỉ ADMIN'
  return `Chỉ ${def.owners.join(', ')} và ADMIN`
}

/** Danh sách nhóm: một cột chọn gọn, không thẻ lồng */
export function GroupList({ policies, selected, onSelect }: { policies: GroupPolicy[] | null; selected: PolicyGroup; onSelect: (g: PolicyGroup) => void }) {
  return (
    <nav aria-label="Nhóm vai trò" className="overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40">
      <p className="border-b border-luna-line px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-luna-body">Nhóm vai trò</p>
      <ul className="divide-y divide-luna-line">
        {POLICY_ORDER.map((g) => {
          const meta = POLICY_META[g]
          const policy = policies?.find((p) => p.group_code === g)
          const active = g === selected
          return (
            <li key={g}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(g)}
                className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                  active ? 'bg-luna-primary/10 shadow-[inset_2px_0_0_var(--color-luna-primary)]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-semibold ${active ? 'text-luna-primary' : 'text-luna-text'}`}>{meta.name}</span>
                  <span className="luna-num block text-xs text-luna-muted">{groupCode(g)}</span>
                </span>
                <span className="luna-num shrink-0 text-xs text-luna-body">{policy ? `${policy.member_count} người` : '…'}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** Chi tiết một nhóm: nghiệp vụ, thông số vận hành, bảng quyền theo mục */
export function GroupDetail({ group, policy }: { group: PolicyGroup; policy: GroupPolicy | undefined }) {
  const meta = POLICY_META[group]
  const value: GroupPolicyUpdate = policy
    ? { permissions: policy.permissions, scope: policy.scope, warehouse: policy.warehouse, max_concurrent_tasks: policy.max_concurrent_tasks }
    : defaultPolicy(group)
  const lease = LEASE_HOURS[group]
  const facts: [string, string][] = [
    ['Phạm vi dữ liệu', SCOPE_LABEL[value.scope]],
    ['Kho áp dụng', WAREHOUSE_LABEL[value.warehouse]],
    ['Task đồng thời', group === 'ADMIN' ? 'Không nhận task' : value.max_concurrent_tasks == null ? 'Không giới hạn' : `Tối đa ${value.max_concurrent_tasks}`],
    ['Lease độc quyền', lease ? `${lease} giờ` : 'Không áp dụng'],
  ]

  return (
    <article className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-2xl font-semibold text-luna-text">
            {meta.name}
            <span className="luna-num text-sm font-medium text-luna-muted">{groupCode(group)}</span>
          </h2>
          <p className="mt-1 text-sm text-luna-body">
            {meta.level}
            {policy && (
              <>
                {' '}
                · <span className="luna-num font-semibold text-luna-text">{policy.active_count}</span>/<span className="luna-num">{policy.member_count}</span> nhân sự đang hoạt động
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-sm">
          {group !== 'ADMIN' && (
            <Link to={`${ADMIN_PATHS.staff}?group=${group}`} className="inline-flex items-center gap-1 font-semibold text-luna-primary hover:underline">
              Xem thành viên <Icon name="arrow_forward" className="text-base" />
            </Link>
          )}
          <Link to={ADMIN_PATHS.auditLogs} className="inline-flex items-center gap-1 font-semibold text-luna-primary hover:underline">
            Lịch sử cấp quyền <Icon name="arrow_forward" className="text-base" />
          </Link>
        </div>
      </header>

      <div className="flex max-w-3xl flex-col gap-1.5 text-sm leading-6">
        <p className="text-luna-text">{meta.duty}</p>
        <p className="text-luna-body">
          <span className="font-semibold text-luna-danger">Không được:</span> {meta.forbidden}. Thao tác ngoài phạm vi bị chặn ở tầng API.
        </p>
      </div>

      <dl className="grid grid-cols-2 border-y border-luna-line lg:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="py-3 pr-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-luna-body">{k}</dt>
            <dd className="mt-1 text-sm font-semibold text-luna-text">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="-mt-3 text-xs leading-5 text-luna-muted">
        {lease
          ? `Quyền xử lý độc quyền ${lease} giờ tính từ lúc nhận task; hết hạn thì task tự trả về hàng đợi, độc lập với hạn SLA hồ sơ.`
          : 'Không có lease: task giữ đến khi nhân viên trả lại, hoàn tất hoặc Admin thu hồi; 24 giờ không thao tác thì hệ thống báo Admin.'}
      </p>

      {SECTIONS.map((s) => (
        <PermissionTable key={s.id} section={s.id} title={s.title} group={group} policy={policy} />
      ))}
    </article>
  )
}

function PermissionTable({ section, title, group, policy }: { section: PermissionSection; title: string; group: PolicyGroup; policy: GroupPolicy | undefined }) {
  const own = PERMISSIONS.filter((p) => p.section === section && ownsPermission(group, p))
  const foreign = FOREIGN_SHOWN.map((c) => PERMISSION_BY_CODE[c]).filter((p) => p && p.section === section && !ownsPermission(group, p))
  if (own.length === 0 && foreign.length === 0) return null
  const granted = own.filter((p) => isGranted(group, policy, p)).length
  return (
    <section aria-label={title} className="overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40">
      <div className="flex items-baseline justify-between gap-3 border-b border-luna-line px-4 py-3">
        <h3 className="text-base font-semibold text-luna-text">{title}</h3>
        <span className="text-xs text-luna-body">
          <span className="luna-num font-semibold text-luna-text">{granted}</span>/<span className="luna-num">{own.length}</span> quyền đang bật
        </span>
      </div>
      <ul className="divide-y divide-luna-line">
        {own.map((p) => (
          <PermissionRow key={p.code} def={p} state={isGranted(group, policy, p) ? 'on' : 'off'} />
        ))}
        {foreign.map((p) => (
          <PermissionRow key={p.code} def={p} state="locked" note={ownerLabel(p)} />
        ))}
      </ul>
    </section>
  )
}

const STATE_META = {
  on: { icon: 'check', cls: 'text-luna-primary', label: 'Đang bật' },
  off: { icon: 'remove', cls: 'text-luna-muted', label: 'Đang tắt' },
  locked: { icon: 'lock', cls: 'text-luna-muted', label: 'Thuộc nhóm khác' },
} as const

function PermissionRow({ def, state, note }: { def: PermissionDef; state: keyof typeof STATE_META; note?: string }) {
  const s = STATE_META[state]
  return (
    <li className={`grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[1.25rem_minmax(0,1fr)_auto] ${state === 'on' ? '' : 'opacity-70'}`}>
      <span className="mt-0.5">
        <Icon name={s.icon} className={`text-base ${s.cls}`} />
        <span className="sr-only">{s.label}</span>
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-luna-text">
          {def.label}
          {def.requiresReason && <span className="text-xs font-medium text-luna-danger">{def.requiresReason}</span>}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-luna-body">{def.description}</p>
      </div>
      <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-3 sm:flex-col sm:items-end sm:gap-1">
        <code className="luna-num text-xs text-luna-muted">{def.code}</code>
        {note && <span className="text-xs text-luna-body">{note}</span>}
      </div>
    </li>
  )
}

/** Ma trận tổng quan: mọi quyền × mọi nhóm trong một bảng, nhìn ranh giới giữa các nhóm */
export function PermissionMatrix({ policies, onOpenGroup }: { policies: GroupPolicy[] | null; onOpenGroup: (g: PolicyGroup) => void }) {
  return (
    <section aria-label="Ma trận quyền" className="overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead className="sticky top-0 bg-luna-surface">
            <tr className="border-b border-luna-line">
              <th scope="col" className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-luna-body">Quyền</th>
              {POLICY_ORDER.map((g) => (
                <th key={g} scope="col" className="w-24 px-2 py-3 text-center">
                  <button type="button" onClick={() => onOpenGroup(g)} className="text-xs font-semibold text-luna-text hover:text-luna-primary" title={`Mở chi tiết nhóm ${POLICY_META[g].name}`}>
                    {POLICY_META[g].name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          {SECTIONS.map((s) => {
            const rows = PERMISSIONS.filter((p) => p.section === s.id)
            if (rows.length === 0) return null
            return (
              <tbody key={s.id}>
                <tr className="border-b border-luna-line bg-white/[0.02]">
                  <th scope="rowgroup" colSpan={POLICY_ORDER.length + 1} className="px-4 py-2 text-xs font-medium uppercase tracking-wider text-luna-body">
                    {s.title}
                  </th>
                </tr>
                {rows.map((p) => (
                  <tr key={p.code} className="border-b border-luna-line/60 last:border-luna-line hover:bg-white/[0.02]">
                    <th scope="row" className="px-4 py-2 font-normal">
                      <span className="block text-sm text-luna-text">
                        {p.label}
                        {p.requiresReason && <span className="ml-2 text-xs text-luna-danger">lý do bắt buộc</span>}
                      </span>
                      <code className="luna-num text-xs text-luna-muted">{p.code}</code>
                    </th>
                    {POLICY_ORDER.map((g) => {
                      const on = isGranted(g, policies?.find((x) => x.group_code === g), p)
                      return (
                        <td key={g} className="px-2 py-2 text-center">
                          {on ? (
                            <>
                              <Icon name="check" className="text-lg text-luna-primary" />
                              <span className="sr-only">Có quyền</span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden className="text-luna-muted/60">·</span>
                              <span className="sr-only">Không có quyền</span>
                            </>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            )
          })}
        </table>
      </div>
    </section>
  )
}

const selectCls =
  'h-10 w-full rounded-md border border-luna-line bg-luna-bg px-3 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none [color-scheme:dark] sm:max-w-md'

/** Theo nhân viên: quyền thực tế = hợp quyền của các nhóm người đó thuộc về */
export function StaffEffectivePanel({ staff, policies }: { staff: AdminStaff[] | null; policies: GroupPolicy[] | null }) {
  const [userId, setUserId] = useState('')
  const person = staff?.find((s) => s.user_id === userId) ?? staff?.[0]
  const sources = new Map<string, PolicyGroup[]>()
  for (const g of person?.staff_groups ?? []) {
    const policy = policies?.find((p) => p.group_code === g)
    for (const def of PERMISSIONS) {
      if (isGranted(g, policy, def)) sources.set(def.code, [...(sources.get(def.code) ?? []), g])
    }
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="effective-staff" className="text-xs font-medium uppercase tracking-wider text-luna-body">
          Nhân viên
        </label>
        <select id="effective-staff" value={person?.user_id ?? ''} onChange={(e) => setUserId(e.target.value)} className={selectCls}>
          {!staff && <option>Đang tải…</option>}
          {staff?.map((s) => (
            <option key={s.user_id} value={s.user_id}>
              {staffName(s)} · {s.user_mail}
            </option>
          ))}
        </select>
        {person && (
          <p className="text-sm text-luna-body">
            Thuộc nhóm{' '}
            <span className="font-semibold text-luna-text">{person.staff_groups.map((g) => POLICY_META[g].name).join(', ') || 'chưa có nhóm'}</span>
            {person.is_locked && <span className="ml-2 font-semibold text-luna-danger">· Đang tạm khoá</span>}
            {' '}· <span className="luna-num font-semibold text-luna-text">{sources.size}</span> quyền thực tế
          </p>
        )}
      </div>
      {person &&
        SECTIONS.map((s) => {
          const rows = PERMISSIONS.filter((p) => p.section === s.id && sources.has(p.code))
          if (rows.length === 0) return null
          return (
            <section key={s.id} aria-label={s.title} className="overflow-hidden rounded-lg border border-luna-line bg-luna-elevated/40">
              <h3 className="border-b border-luna-line px-4 py-3 text-base font-semibold text-luna-text">{s.title}</h3>
              <ul className="divide-y divide-luna-line">
                {rows.map((p) => (
                  <li key={p.code} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-luna-text">{p.label}</span>
                      <code className="luna-num text-xs text-luna-muted">{p.code}</code>
                    </span>
                    <span className="shrink-0 text-xs text-luna-body">từ {sources.get(p.code)!.map((g) => POLICY_META[g].name).join(', ')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      {person && <p className="text-xs text-luna-muted">Quyền thực tế là hợp quyền của mọi nhóm. Đổi nhóm của nhân viên ở trang Nhân viên.</p>}
    </div>
  )
}
