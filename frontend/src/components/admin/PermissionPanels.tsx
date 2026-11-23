// Các khối giao diện của trang Phân quyền truy cập (Luna Cyana).
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../common/Icon'
import type { AdminStaff } from '../../types/adminStaff'
import type { GroupPolicy, GroupPolicyUpdate, PermissionScope, PolicyGroup, WarehouseScope } from '../../types/permission'
import { ADMIN_PATHS } from '../../utils/adminPaths'
import { LEASE_HOURS, PERMISSIONS, PERMISSION_BY_CODE, POLICY_META, POLICY_ORDER, ownsPermission } from './permissionCatalog'
import type { PermissionDef, PermissionSection } from './permissionCatalog'
import { GROUP_CHIP, adminCard, staffName } from './staffAdminConfig'

const pad2 = (n: number) => String(n).padStart(2, '0')

export function GroupList({
  policies,
  selected,
  dirty,
  onSelect,
  onPreview,
}: {
  policies: GroupPolicy[] | null
  selected: PolicyGroup
  dirty: Set<PolicyGroup>
  onSelect: (g: PolicyGroup) => void
  onPreview: (g: PolicyGroup | null) => void
}) {
  return (
    <section aria-labelledby="group-list-title" className={`${adminCard} p-4`}>
      <h2 id="group-list-title" className="flex items-center justify-between gap-2 px-2 pb-3 text-xs font-bold uppercase tracking-[0.1em] text-luna-text">
        Danh mục nhóm vai trò
        <span className="whitespace-nowrap font-mono text-[11px] font-semibold text-luna-primary">{pad2(POLICY_ORDER.length)} nhóm chuẩn</span>
      </h2>
      <ul className="flex flex-col gap-2" onMouseLeave={() => onPreview(null)}>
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
                onMouseEnter={() => onPreview(g)}
                onFocus={() => onPreview(g)}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                  active ? 'border-luna-primary/50 bg-luna-primary/10' : 'border-white/5 bg-luna-bg hover:border-white/15'
                }`}
              >
                <span
                  aria-hidden
                  className={`grid size-9 shrink-0 place-items-center rounded-lg ${active ? 'bg-luna-primary text-luna-on-primary' : 'bg-luna-card text-luna-body'}`}
                >
                  <Icon name={meta.icon} className="text-lg" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`flex flex-wrap items-center gap-x-2 text-sm font-semibold ${active ? 'text-luna-primary' : 'text-luna-text'}`}>
                    {meta.name}
                    <span className="text-xs font-medium text-luna-muted">({g === 'ADMIN' ? 'toàn quyền' : g})</span>
                    {dirty.has(g) && <span className="size-1.5 rounded-full bg-luna-danger" title="Có thay đổi chưa lưu" />}
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-luna-muted">{meta.tagline}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      g === 'ADMIN' ? 'bg-luna-primary text-luna-on-primary' : 'border border-white/10 bg-luna-card text-luna-text'
                    }`}
                  >
                    {g === 'ADMIN' ? 'ADMIN' : 'STAFF'}
                  </span>
                  <span className="text-[11px] text-luna-muted">{policy ? `${policy.member_count} nhân sự` : '…'}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Xem nhanh quyền nghiệp vụ của nhóm đang rê chuột (hoặc nhóm kế tiếp) mà không đổi lựa chọn */
export function GroupPreview({ group, policy }: { group: PolicyGroup; policy?: GroupPolicy }) {
  const meta = POLICY_META[group]
  const actions = PERMISSIONS.filter((p) => p.section === 'QUEUE' && p.owners !== 'ALL' && ownsPermission(group, p) && group !== 'ADMIN')
  const shown = group === 'ADMIN' ? PERMISSIONS.filter((p) => p.section === 'ADMIN') : actions
  return (
    <section aria-label={`Xem trước nhóm ${meta.name}`} className={`${adminCard} hidden p-5 xl:block`}>
      <h2 className="flex items-start justify-between gap-2 text-sm font-semibold text-luna-text">
        <span className="flex items-center gap-2">
          <Icon name="visibility" className="text-base text-luna-primary" />
          Xem trước: Nhóm {meta.name}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-luna-primary">Quyền lõi</span>
      </h2>
      <p className="mt-2 text-xs leading-5 text-luna-muted">{meta.duty}</p>
      <ul className="mt-3 flex flex-col gap-1.5">
        {shown.map((p) => {
          const on = group === 'ADMIN' || (policy?.permissions.includes(p.code) ?? true)
          const strict = Boolean(p.requiresReason)
          return (
            <li
              key={p.code}
              className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-5 ${
                strict ? 'border border-luna-danger/30 bg-luna-danger-fill/40 text-luna-danger' : 'bg-luna-bg text-luna-text'
              } ${on ? '' : 'opacity-50 line-through'}`}
            >
              <Icon name={strict ? 'warning' : 'check'} className="mt-0.5 text-sm!" />
              <span>
                {p.label}
                {strict && ` – ${p.requiresReason?.toLowerCase()}`}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function PolicyNote() {
  return (
    <section className={`${adminCard} flex items-start gap-3 p-5`}>
      <Icon name="verified_user" className="text-2xl text-luna-primary" />
      <div>
        <h2 className="text-sm font-semibold text-luna-text">Chính sách phân quyền Luna Cyana</h2>
        <p className="mt-1 text-xs leading-5 text-luna-muted">
          Hệ thống kiểm tra theo permission, không theo tên nhóm. Quyền mới có hiệu lực khi nhân viên được cấp lại phiên (tối đa 15 phút).
        </p>
      </div>
    </section>
  )
}

export function GroupHeader({ group, policy }: { group: PolicyGroup; policy?: GroupPolicy }) {
  const meta = POLICY_META[group]
  return (
    <section className={`${adminCard} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}>
      <div className="flex items-center gap-4">
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-luna-primary text-luna-on-primary">
          <Icon name={meta.icon} className="text-3xl" />
        </span>
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold text-luna-text">
            Nhóm {meta.name}
            <span className="text-base font-semibold text-luna-muted">({group === 'ADMIN' ? 'toàn quyền' : group})</span>
            <span className="rounded-md border border-luna-primary/30 bg-luna-primary/10 px-2 py-0.5 text-xs font-semibold text-luna-primary">{meta.level}</span>
          </h2>
          <p className="mt-1 flex items-center gap-2 text-sm text-luna-body">
            <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" />
            {policy ? `${policy.active_count} / ${policy.member_count} nhân sự hoạt động` : 'Đang tải…'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {group !== 'ADMIN' && (
          <Link
            to={`${ADMIN_PATHS.staff}?group=${group}`}
            className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
          >
            <Icon name="group" className="text-base" />
            {policy?.member_count ?? '…'} thành viên
          </Link>
        )}
        <Link
          to={ADMIN_PATHS.auditLogs}
          className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
        >
          <Icon name="history" className="text-base" />
          Lịch sử cấp quyền
        </Link>
      </div>
    </section>
  )
}

export function DutyCard({ group }: { group: PolicyGroup }) {
  const meta = POLICY_META[group]
  return (
    <section className="flex items-start gap-3 rounded-2xl border border-luna-primary/20 bg-luna-primary/[0.04] p-5">
      <Icon name="info" className="text-xl text-luna-primary" />
      <div>
        <h3 className="text-sm font-semibold text-luna-text">Mô tả nghiệp vụ & ranh giới quyền hạn</h3>
        <p className="mt-1.5 text-sm leading-6 text-luna-body">
          {meta.duty} <b className="font-semibold text-luna-danger">Tuyệt đối {meta.forbidden}.</b> Các thao tác ngoài phạm vi bị chặn ở tầng API.
        </p>
      </div>
    </section>
  )
}

const selectCls =
  'mt-2 h-11 w-full rounded-lg border border-white/10 bg-luna-bg px-3 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none [color-scheme:dark] disabled:opacity-60'

export function ScopeCard({
  group,
  value,
  readOnly,
  onChange,
}: {
  group: PolicyGroup
  value: GroupPolicyUpdate
  readOnly: boolean
  onChange: (next: Partial<GroupPolicyUpdate>) => void
}) {
  return (
    <section className={`${adminCard} p-5 sm:p-6`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.08em] text-luna-text">
          <Icon name="filter_alt" className="text-lg text-luna-primary" />
          Thiết lập phạm vi tác nghiệp (Scope)
        </h3>
        <p className="text-xs text-luna-muted">Áp dụng cho toàn bộ nhân sự nhóm {group === 'ADMIN' ? 'Admin' : group}</p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold uppercase tracking-[0.06em] text-luna-body">
          Phạm vi dữ liệu
          <select
            value={value.scope}
            disabled={readOnly}
            onChange={(e) => onChange({ scope: e.target.value as PermissionScope })}
            className={selectCls}
          >
            <option value="ASSIGNED">Việc được giao (ASSIGNED)</option>
            <option value="ALL">Toàn sàn (ALL)</option>
          </select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-[0.06em] text-luna-body">
          Kho áp dụng
          <select
            value={value.warehouse}
            disabled={readOnly}
            onChange={(e) => onChange({ warehouse: e.target.value as WarehouseScope })}
            className={selectCls}
          >
            <option value="ALL">Kho Bày Bán & Kho Ký Gửi</option>
            <option value="DIRECT_SALE">Chỉ Kho Bày Bán</option>
            <option value="CONSIGNMENT">Chỉ Kho Ký Gửi</option>
          </select>
        </label>
      </div>
    </section>
  )
}

function SectionShell({ index, title, aside, children }: { index: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${adminCard} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-3 text-base font-bold text-luna-text">
          <span className="rounded-md border border-white/10 bg-luna-card px-2 py-0.5 font-mono text-xs text-luna-primary">{index}</span>
          {title}
        </h3>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function PermissionTile({ def, checked, locked, lockLabel, onToggle }: { def: PermissionDef; checked: boolean; locked: boolean; lockLabel?: string; onToggle: () => void }) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border p-4 transition ${
        locked ? 'cursor-not-allowed border-white/5 bg-luna-bg/60 opacity-60' : checked ? 'cursor-pointer border-luna-primary/30 bg-luna-card' : 'cursor-pointer border-white/5 bg-luna-bg hover:border-white/15'
      }`}
    >
      <input type="checkbox" checked={checked} disabled={locked} onChange={onToggle} className="mt-1 size-4 shrink-0 accent-luna-primary" />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-luna-text">
          {def.label}
          {def.requiresReason && <span className="text-[10px] font-bold uppercase tracking-wide text-luna-danger">{def.requiresReason}</span>}
          {lockLabel && <span className="rounded border border-luna-danger/40 bg-luna-danger-fill/50 px-1.5 py-0.5 text-[10px] font-bold text-luna-danger">{lockLabel}</span>}
        </span>
        <span className="mt-1 block text-xs leading-5 text-luna-muted">{def.description}</span>
        <span className="mt-1.5 block font-mono text-[10px] text-luna-muted">{def.code}</span>
      </span>
    </label>
  )
}

function ownerLabel(def: PermissionDef) {
  if (def.owners === 'ALL') return 'Mọi nhóm'
  if (def.owners.length === 0) return 'Chỉ ADMIN'
  return `Chỉ ${def.owners.join(' / ')} / ADMIN`
}

export function PermissionSectionCard({
  index,
  title,
  section,
  group,
  value,
  readOnly,
  showForeign,
  onToggle,
}: {
  index: string
  title: string
  section: PermissionSection
  group: PolicyGroup
  value: GroupPolicyUpdate
  readOnly: boolean
  /** Hiện thêm (khoá) quyền nhạy cảm của nhóm khác để Admin thấy ranh giới */
  showForeign?: string[]
  onToggle: (code: string) => void
}) {
  const own = PERMISSIONS.filter((p) => p.section === section && ownsPermission(group, p))
  const foreign = (showForeign ?? []).map((c) => PERMISSION_BY_CODE[c]).filter((p) => p && p.section === section && !ownsPermission(group, p))
  if (own.length === 0 && foreign.length === 0) return null
  const enabled = own.filter((p) => readOnly || value.permissions.includes(p.code)).length
  return (
    <SectionShell index={index} title={title} aside={<span className="text-xs font-semibold text-luna-primary">{enabled} quyền kích hoạt</span>}>
      <div className="grid gap-3 md:grid-cols-2">
        {own.map((p) => (
          <PermissionTile key={p.code} def={p} checked={readOnly || value.permissions.includes(p.code)} locked={readOnly} onToggle={() => onToggle(p.code)} />
        ))}
        {foreign.map((p) => (
          <PermissionTile key={p.code} def={p} checked={false} locked lockLabel={ownerLabel(p)} onToggle={() => undefined} />
        ))}
      </div>
    </SectionShell>
  )
}

export function ConcurrencyCard({ value, readOnly, onChange }: { value: number | null; readOnly: boolean; onChange: (next: number | null) => void }) {
  const limited = value !== null
  const btn =
    'grid size-9 place-items-center rounded-lg border border-white/10 bg-luna-card text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary disabled:opacity-40'
  return (
    <SectionShell index="02" title="Giới hạn xử lý (Concurrency)" aside={<span className="font-mono text-xs text-luna-muted">Đề xuất</span>}>
      <div className="flex flex-col gap-4 rounded-xl border border-white/5 bg-luna-bg p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Icon name="speed" className="text-2xl text-luna-primary" />
          <div>
            <p className="text-sm font-semibold text-luna-text">Task đồng thời tối đa trên mỗi nhân viên</p>
            <p className="mt-1 text-xs leading-5 text-luna-muted">
              Spec hiện tại không giới hạn số task một nhân viên giữ cùng lúc. Bật giới hạn để đảm bảo chất lượng và SLA.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
          <label className="flex items-center gap-2 text-xs font-semibold text-luna-body">
            <input type="checkbox" checked={limited} disabled={readOnly} onChange={() => onChange(limited ? null : 1)} className="size-4 accent-luna-primary" />
            Bật giới hạn
          </label>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Giảm" disabled={readOnly || !limited || value <= 1} onClick={() => onChange((value ?? 1) - 1)} className={btn}>
              <Icon name="remove" className="text-base" />
            </button>
            <span className="min-w-24 text-center text-sm text-luna-text" aria-live="polite">
              {limited ? (
                <>
                  <b className="text-lg text-luna-primary tabular-nums">{value}</b> hồ sơ
                </>
              ) : (
                'Không giới hạn'
              )}
            </span>
            <button type="button" aria-label="Tăng" disabled={readOnly || !limited || value >= 20} onClick={() => onChange((value ?? 0) + 1)} className={btn}>
              <Icon name="add" className="text-base" />
            </button>
          </div>
        </div>
      </div>
    </SectionShell>
  )
}

export function LeaseCard({ group }: { group: PolicyGroup }) {
  const hours = LEASE_HOURS[group]
  return (
    <section className={`${adminCard} flex items-start gap-4 p-5 sm:p-6`}>
      <Icon name="timer" className="text-3xl text-luna-primary" />
      <div className="min-w-0">
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold uppercase tracking-[0.08em] text-luna-primary">
          Cơ chế lease độc quyền
          <span className="rounded border border-white/10 bg-luna-card px-1.5 py-0.5 font-mono text-[10px] text-luna-body">
            {hours ? `TTL: ${hours * 3600}s (${hours} giờ)` : 'Không áp dụng'}
          </span>
        </h3>
        <p className="mt-2 text-sm leading-6 text-luna-body">
          {hours ? (
            <>
              Quyền xử lý độc quyền <b className="text-luna-primary">{hours} giờ</b>, chỉ bắt đầu khi nhận task thành công. Hết lease, task tự động thu hồi và trả về
              hàng đợi cho nhân viên khác.
            </>
          ) : (
            'Hàng đợi của nhóm này không có lease: task giữ đến khi nhân viên trả lại, hoàn tất hoặc Admin thu hồi; 24 giờ không thao tác thì hệ thống báo Admin.'
          )}
        </p>
        {hours && (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-luna-muted">
            <span className="inline-flex items-center gap-1"><Icon name="lock" className="text-sm!" /> Khoá tác vụ tự động</span>
            <span className="inline-flex items-center gap-1"><Icon name="history" className="text-sm!" /> Hết hạn hoàn trả ngay</span>
            <span className="inline-flex items-center gap-1"><Icon name="sync_alt" className="text-sm!" /> Độc lập với hạn SLA hồ sơ</span>
          </p>
        )}
      </div>
    </section>
  )
}

/** Chế độ "Theo nhân viên": quyền thực tế = hợp quyền của các nhóm người đó thuộc về */
export function StaffEffectivePanel({ staff, policies }: { staff: AdminStaff[] | null; policies: GroupPolicy[] | null }) {
  const [userId, setUserId] = useState('')
  const person = staff?.find((s) => s.user_id === userId) ?? staff?.[0]
  const perms = new Map<string, Set<string>>()
  for (const g of person?.staff_groups ?? []) {
    for (const code of policies?.find((p) => p.group_code === g)?.permissions ?? []) {
      if (!perms.has(code)) perms.set(code, new Set())
      perms.get(code)!.add(g)
    }
  }
  return (
    <section className={`${adminCard} flex flex-col gap-5 p-5 sm:p-6`}>
      <label className="text-xs font-semibold uppercase tracking-[0.06em] text-luna-body">
        Nhân viên
        <select value={person?.user_id ?? ''} onChange={(e) => setUserId(e.target.value)} className={selectCls}>
          {!staff && <option>Đang tải…</option>}
          {staff?.map((s) => (
            <option key={s.user_id} value={s.user_id}>
              {staffName(s)} · {s.user_mail}
            </option>
          ))}
        </select>
      </label>
      {person && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm text-luna-body">
            Thuộc nhóm:
            {person.staff_groups.map((g) => (
              <span key={g} className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${GROUP_CHIP[g]}`}>
                {g}
              </span>
            ))}
            {person.is_locked && <span className="rounded-md border border-luna-danger/40 bg-luna-danger-fill/50 px-2 py-0.5 text-xs font-semibold text-luna-danger">Đang tạm khoá</span>}
          </div>
          <ul className="grid gap-2 md:grid-cols-2">
            {PERMISSIONS.filter((p) => perms.has(p.code)).map((p) => (
              <li key={p.code} className="flex items-start gap-3 rounded-xl border border-white/5 bg-luna-bg p-3">
                <Icon name="check_circle" className="text-lg text-luna-primary" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-luna-text">{p.label}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-luna-muted">
                    {p.code} · từ {[...perms.get(p.code)!].join(', ')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-luna-muted">Quyền thực tế là hợp quyền của mọi nhóm. Đổi nhóm của nhân viên ở trang Nhân viên.</p>
        </>
      )}
    </section>
  )
}
