import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { adminCard } from '../../components/admin/staffAdminConfig'
import { POLICY_META, POLICY_ORDER, defaultPolicy } from '../../components/admin/permissionCatalog'
import {
  ConcurrencyCard,
  DutyCard,
  GroupHeader,
  GroupList,
  GroupPreview,
  LeaseCard,
  PermissionSectionCard,
  PolicyNote,
  ScopeCard,
  StaffEffectivePanel,
} from '../../components/admin/PermissionPanels'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService, listAllStaff } from '../../services/adminStaffService'
import type { AdminStaff } from '../../types/adminStaff'
import type { GroupPolicy, GroupPolicyUpdate, PolicyGroup } from '../../types/permission'

const isPolicyGroup = (v: string | null): v is PolicyGroup => POLICY_ORDER.includes(v as PolicyGroup)

const toUpdate = (p: GroupPolicy): GroupPolicyUpdate => ({
  permissions: [...p.permissions],
  scope: p.scope,
  warehouse: p.warehouse,
  max_concurrent_tasks: p.max_concurrent_tasks,
})

/** Phân quyền truy cập: ma trận permission + scope cho 5 nhóm Staff (Admin chỉ xem). */
export function AdminPermissionsPage() {
  const [params, setParams] = useSearchParams()
  const groupParam = params.get('group')
  const selected: PolicyGroup = isPolicyGroup(groupParam) ? groupParam : 'REVIEW'
  const view = params.get('view') === 'staff' ? 'staff' : 'group'

  const [policies, setPolicies] = useState<GroupPolicy[] | null>(null)
  const [staff, setStaff] = useState<AdminStaff[] | null>(null)
  const [preview, setPreview] = useState<PolicyGroup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let active = true
    Promise.allSettled([adminStaffService.listGroupPolicies(), listAllStaff()])
      .then(([p, s]) => {
        if (!active) return
        setPolicies(p.status === 'fulfilled' ? p.value.groups : null)
        setStaff(s.status === 'fulfilled' ? s.value : null)
        const errors = [
          p.status === 'rejected' ? `Không tải được chính sách quyền. ${getErrorMessage(p.reason)}` : null,
          s.status === 'rejected' ? `Không tải được danh sách nhân viên. ${getErrorMessage(s.reason)}` : null,
        ].filter(Boolean)
        setError(errors.length ? errors.join(' ') : null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [tick])

  // v0.8 (quyết định 23): Admin chỉ xem ma trận quyền Staff, không sửa trên giao diện
  const saved = policies?.find((p) => p.group_code === selected)
  const value: GroupPolicyUpdate = saved ? toUpdate(saved) : defaultPolicy(selected)
  const noDirty = new Set<PolicyGroup>()
  const ignore = () => {}

  function setParam(key: string, v: string | undefined) {
    const sp = new URLSearchParams(params)
    if (v) sp.set(key, v)
    else sp.delete(key)
    setParams(sp)
  }

  const totalStaff = staff?.length
  const meta = POLICY_META[selected]
  const previewGroup = preview && preview !== selected ? preview : POLICY_ORDER.find((g) => g !== selected && g !== 'ADMIN')!
  const segBtn = (active: boolean) =>
    `inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition ${
      active ? 'bg-luna-primary/10 text-luna-primary' : 'text-luna-body hover:bg-white/5 hover:text-luna-text'
    }`

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <nav aria-label="Vị trí cấu hình" className="flex flex-wrap items-center gap-2 text-xs">
          {[
            ['badge', 'Vai trò (Role)'],
            ['layers', `Nhóm quyền: ${meta.name}${selected === 'ADMIN' ? '' : ` (${selected})`}`],
            ['tune', 'Ma trận quyền hạn & phạm vi (Scope)'],
          ].map(([icon, label], i) => (
            <span key={label} className="flex items-center gap-2">
              {i > 0 && <Icon name="chevron_right" className="text-base text-luna-muted" />}
              <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold ${i === 1 ? 'border-white/10 bg-luna-card text-luna-text' : 'border-white/5 bg-luna-surface text-luna-primary'}`}>
                <Icon name={icon} className="text-sm!" />
                {label}
              </span>
            </span>
          ))}
        </nav>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div role="group" aria-label="Chế độ xem" className={`${adminCard} flex gap-1 self-start p-1`}>
            <button type="button" aria-pressed={view === 'group'} onClick={() => setParam('view', undefined)} className={segBtn(view === 'group')}>
              <Icon name="groups" className="text-base" /> Theo nhóm vai trò
            </button>
            <button type="button" aria-pressed={view === 'staff'} onClick={() => setParam('view', 'staff')} className={segBtn(view === 'staff')}>
              <Icon name="person" className="text-base" /> Theo nhân viên
            </button>
          </div>
          <p className="flex items-center gap-2 text-sm text-luna-muted">
            <Icon name="visibility" className="text-base text-luna-primary" /> Chỉ xem: ma trận quyền Staff không sửa trên giao diện (đặc tả v0.8).
          </p>
        </div>
      </div>

      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="bm-ui-title flex flex-wrap items-center gap-3 text-[2rem] text-luna-text sm:text-[2.5rem]">
            Phân quyền truy cập
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-luna-primary">RBAC + Scope</span>
          </h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">
            Xem vai trò, ma trận quyền hạn và phạm vi tác nghiệp (Scope) của từng nhóm Staff trong Luna Cyana.
          </p>
        </div>
        <dl className={`${adminCard} grid shrink-0 grid-cols-3 gap-4 p-4 text-sm sm:gap-6 sm:px-6`}>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-luna-muted">Cấu trúc vai trò</dt>
            <dd className="mt-1 font-bold text-luna-text">
              {String(POLICY_ORDER.length).padStart(2, '0')} nhóm · {totalStaff ?? '…'} nhân sự
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-luna-muted">Chính sách lease</dt>
            <dd className="mt-1 font-bold text-luna-primary">Chỉ REVIEW có lease · tối đa 5 task</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-luna-muted">Trạng thái audit</dt>
            <dd className="mt-1 flex items-center gap-1.5 font-semibold text-luna-primary">
              <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Ghi nhận thời gian thực
            </dd>
          </div>
        </dl>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
          <span>{error}</span>
          {!policies && (
            <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
              Thử lại
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-5">
          <GroupList policies={policies} selected={selected} dirty={noDirty} onSelect={(g) => setParam('group', g)} onPreview={setPreview} />
          <GroupPreview group={previewGroup} policy={policies?.find((p) => p.group_code === previewGroup)} />
          <PolicyNote />
        </aside>

        {view === 'staff' ? (
          <StaffEffectivePanel staff={staff} policies={policies} />
        ) : (
          <div className="flex min-w-0 flex-col gap-5">
            <GroupHeader group={selected} policy={saved} />
            <DutyCard group={selected} />
            {selected === 'ADMIN' && (
              <p className="flex items-center gap-2 rounded-xl border border-white/10 bg-luna-card px-4 py-3 text-sm text-luna-body">
                <Icon name="lock" className="text-base text-luna-primary" />
                Quyền của Admin cố định theo hệ thống, chỉ xem.
              </p>
            )}
            <ScopeCard group={selected} value={value} readOnly onChange={ignore} />
            <PermissionSectionCard index="01" title="Hàng đợi & quy trình xử lý" section="QUEUE" group={selected} value={value} readOnly onToggle={ignore} />
            {selected !== 'ADMIN' && <ConcurrencyCard value={value.max_concurrent_tasks} readOnly onChange={ignore} />}
            <PermissionSectionCard
              index="03"
              title="Tra cứu & báo cáo"
              section="LOOKUP"
              group={selected}
              value={value}
              readOnly
              showForeign={['REPORT.REVENUE.VIEW', 'PAYOUT.VIEW']}
              onToggle={ignore}
            />
            {selected === 'ADMIN' && <PermissionSectionCard index="04" title="Quyền chỉ Admin" section="ADMIN" group={selected} value={value} readOnly onToggle={ignore} />}
            <LeaseCard group={selected} />
          </div>
        )}
      </div>
    </div>
  )
}
