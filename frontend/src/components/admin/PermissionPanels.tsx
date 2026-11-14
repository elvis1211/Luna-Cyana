// Các khối giao diện của trang Phân quyền truy cập (BLUEMOON).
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
      <h2 id="group-list-title" className="flex items-center justify-between gap-2 px-2 pb-3 text-xs font-bold uppercase tracking-[0.1em] text-stone-200">
        Danh mục nhóm vai trò
        <span className="whitespace-nowrap font-mono text-[11px] font-semibold text-amber-300">{pad2(POLICY_ORDER.length)} nhóm chuẩn</span>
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
                  active ? 'border-amber-300/50 bg-amber-300/10' : 'border-white/5 bg-[#03111c] hover:border-white/15'
                }`}
              >
                <span
                  aria-hidden
                  className={`grid size-9 shrink-0 place-items-center rounded-lg ${active ? 'bg-amber-300 text-amber-950' : 'bg-[#0a2537] text-stone-300'}`}
                >
                  <Icon name={meta.icon} className="text-lg" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`flex flex-wrap items-center gap-x-2 text-sm font-semibold ${active ? 'text-amber-300' : 'text-stone-50'}`}>
                    {meta.name}
                    <span className="text-xs font-medium text-stone-400">({g === 'ADMIN' ? 'toàn quyền' : g})</span>
                    {dirty.has(g) && <span className="size-1.5 rounded-full bg-red-400" title="Có thay đổi chưa lưu" />}
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-stone-400">{meta.tagline}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      g === 'ADMIN' ? 'bg-amber-300 text-amber-950' : 'border border-white/10 bg-[#0a2537] text-stone-200'
                    }`}
                  >
                    {g === 'ADMIN' ? 'ADMIN' : 'STAFF'}
                  </span>
                  <span className="text-[11px] text-stone-400">{policy ? `${policy.member_count} nhân sự` : '…'}</span>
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
      <h2 className="flex items-start justify-between gap-2 text-sm font-semibold text-stone-50">
        <span className="flex items-center gap-2">
          <Icon name="visibility" className="text-base text-amber-300" />
          Xem trước: Nhóm {meta.name}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-amber-300">Quyền lõi</span>
      </h2>
      <p className="mt-2 text-xs leading-5 text-stone-400">{meta.duty}</p>
      <ul className="mt-3 flex flex-col gap-1.5">
        {shown.map((p) => {
          const on = group === 'ADMIN' || (policy?.permissions.includes(p.code) ?? true)
          const strict = Boolean(p.requiresReason)
          return (
            <li
              key={p.code}
              className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-5 ${
                strict ? 'border border-red-400/30 bg-red-900/40 text-red-300' : 'bg-[#03111c] text-stone-200'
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
      <Icon name="verified_user" className="text-2xl text-amber-300" />
      <div>
        <h2 className="text-sm font-semibold text-stone-50">Chính sách phân quyền BLUEMOON</h2>
        <p className="mt-1 text-xs leading-5 text-stone-400">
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
        <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-xl bg-amber-300 text-amber-950">
          <Icon name={meta.icon} className="text-3xl" />
        </span>
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold text-stone-50">
            Nhóm {meta.name}
            <span className="text-base font-semibold text-stone-400">({group === 'ADMIN' ? 'toàn quyền' : group})</span>
            <span className="rounded-md border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-xs font-semibold text-amber-300">{meta.level}</span>
          </h2>
          <p className="mt-1 flex items-center gap-2 text-sm text-stone-300">
            <span aria-hidden className="size-1.5 rounded-full bg-amber-300" />
            {policy ? `${policy.active_count} / ${policy.member_count} nhân sự hoạt động` : 'Đang tải…'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {group !== 'ADMIN' && (
          <Link
            to={`${ADMIN_PATHS.staff}?group=${group}`}
            className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-[#0a2537] px-3 text-sm font-semibold text-stone-100 transition hover:border-amber-300/40 hover:text-amber-300"
          >
            <Icon name="group" className="text-base" />
            {policy?.member_count ?? '…'} thành viên
          </Link>
        )}
        <Link
          to={ADMIN_PATHS.auditLogs}
          className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-[#0a2537] px-3 text-sm font-semibold text-stone-100 transition hover:border-amber-300/40 hover:text-amber-300"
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
    <section className="flex items-start gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] p-5">
      <Icon name="info" className="text-xl text-amber-300" />
      <div>
        <h3 className="text-sm font-semibold text-stone-50">Mô tả nghiệp vụ & ranh giới quyền hạn</h3>
        <p className="mt-1.5 text-sm leading-6 text-stone-300">
          {meta.duty} <b className="font-semibold text-red-300">Tuyệt đối {meta.forbidden}.</b> Các thao tác ngoài phạm vi bị chặn ở tầng API.
        </p>
      </div>
    </section>
  )
}

const selectCls =
  'mt-2 h-11 w-full rounded-lg border border-white/10 bg-[#03111c] px-3 text-sm text-stone-100 focus:border-amber-300/60 focus:outline-none [color-scheme:dark] disabled:opacity-60'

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
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.08em] text-stone-50">
          <Icon name="filter_alt" className="text-lg text-amber-300" />
          Thiết lập phạm vi tác nghiệp (Scope)
        </h3>
        <p className="text-xs text-stone-400">Áp dụng cho toàn bộ nhân sự nhóm {group === 'ADMIN' ? 'Admin' : group}</p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold uppercase tracking-[0.06em] text-stone-300">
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
        <label className="text-xs font-semibold uppercase tracking-[0.06em] text-stone-300">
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
        <h3 className="flex items-center gap-3 text-base font-bold text-stone-50">
          <span className="rounded-md border border-white/10 bg-[#0a2537] px-2 py-0.5 font-mono text-xs text-amber-300">{index}</span>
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
        locked ? 'cursor-not-allowed border-white/5 bg-[#03111c]/60 opacity-60' : checked ? 'cursor-pointer border-amber-300/30 bg-[#0a2537]' : 'cursor-pointer border-white/5 bg-[#03111c] hover:border-white/15'
      }`}
    >
      <input type="checkbox" checked={checked} disabled={locked} onChange={onToggle} className="mt-1 size-4 shrink-0 accent-[#74dce5]" />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-stone-50">
          {def.label}
          {def.requiresReason && <span className="text-[10px] font-bold uppercase tracking-wide text-red-300">{def.requiresReason}</span>}
          {lockLabel && <span className="rounded border border-red-400/40 bg-red-900/50 px-1.5 py-0.5 text-[10px] font-bold text-red-300">{lockLabel}</span>}
        </span>
        <span className="mt-1 block text-xs leading-5 text-stone-400">{def.description}</span>
        <span className="mt-1.5 block font-mono text-[10px] text-stone-500">{def.code}</span>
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
    <SectionShell index={index} title={title} aside={<span className="text-xs font-semibold text-amber-300">{enabled} quyền kích hoạt</span>}>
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
    'grid size-9 place-items-center rounded-lg border border-white/10 bg-[#0a2537] text-stone-100 transition hover:border-amber-300/40 hover:text-amber-300 disabled:opacity-40'
  return (
    <SectionShell index="02" title="Giới hạn xử lý (Concurrency)" aside={<span className="font-mono text-xs text-stone-400">Đề xuất</span>}>
      <div className="flex flex-col gap-4 rounded-xl border border-white/5 bg-[#03111c] p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <Icon name="speed" className="text-2xl text-amber-300" />
          <div>
            <p className="text-sm font-semibold text-stone-50">Task đồng thời tối đa trên mỗi nhân viên</p>
            <p className="mt-1 text-xs leading-5 text-stone-400">
              Spec hiện tại không giới hạn số task một nhân viên giữ cùng lúc. Bật giới hạn để đảm bảo chất lượng và SLA.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
          <label className="flex items-center gap-2 text-xs font-semibold text-stone-300">
            <input type="checkbox" checked={limited} disabled={readOnly} onChange={() => onChange(limited ? null : 1)} className="size-4 accent-[#74dce5]" />
            Bật giới hạn
          </label>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Giảm" disabled={readOnly || !limited || value <= 1} onClick={() => onChange((value ?? 1) - 1)} className={btn}>
              <Icon name="remove" className="text-base" />
            </button>
            <span className="min-w-24 text-center text-sm text-stone-100" aria-live="polite">
              {limited ? (
                <>
                  <b className="text-lg text-amber-300 tabular-nums">{value}</b> hồ sơ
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
      <Icon name="timer" className="text-3xl text-amber-300" />
      <div className="min-w-0">
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold uppercase tracking-[0.08em] text-amber-300">
          Cơ chế lease độc quyền
          <span className="rounded border border-white/10 bg-[#0a2537] px-1.5 py-0.5 font-mono text-[10px] text-stone-300">
            {hours ? `TTL: ${hours * 3600}s (${hours} giờ)` : 'Không áp dụng'}
          </span>
        </h3>
        <p className="mt-2 text-sm leading-6 text-stone-300">
          {hours ? (
            <>
              Quyền xử lý độc quyền <b className="text-amber-300">{hours} giờ</b>, chỉ bắt đầu khi nhận task thành công. Hết lease, task tự động thu hồi và trả về
              hàng đợi cho nhân viên khác.
            </>
          ) : (
            'Hàng đợi của nhóm này không có lease: task giữ đến khi nhân viên trả lại, hoàn tất hoặc Admin thu hồi.'
          )}
        </p>
        {hours && (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-400">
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
      <label className="text-xs font-semibold uppercase tracking-[0.06em] text-stone-300">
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
          <div className="flex flex-wrap items-center gap-2 text-sm text-stone-300">
            Thuộc nhóm:
            {person.staff_groups.map((g) => (
              <span key={g} className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${GROUP_CHIP[g]}`}>
                {g}
              </span>
            ))}
            {person.is_locked && <span className="rounded-md border border-red-400/40 bg-red-900/50 px-2 py-0.5 text-xs font-semibold text-red-300">Đang tạm khoá</span>}
          </div>
          <ul className="grid gap-2 md:grid-cols-2">
            {PERMISSIONS.filter((p) => perms.has(p.code)).map((p) => (
              <li key={p.code} className="flex items-start gap-3 rounded-xl border border-white/5 bg-[#03111c] p-3">
                <Icon name="check_circle" className="text-lg text-amber-300" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-stone-50">{p.label}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-stone-500">
                    {p.code} · từ {[...perms.get(p.code)!].join(', ')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-stone-400">Quyền thực tế là hợp quyền của mọi nhóm. Đổi nhóm của nhân viên ở trang Nhân viên.</p>
        </>
      )}
    </section>
  )
}
