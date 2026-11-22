import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Notice } from '../../components/admin/staffAdminUi'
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

function samePolicy(a: GroupPolicyUpdate, b: GroupPolicyUpdate) {
  return (
    a.scope === b.scope &&
    a.warehouse === b.warehouse &&
    a.max_concurrent_tasks === b.max_concurrent_tasks &&
    a.permissions.length === b.permissions.length &&
    a.permissions.every((c) => b.permissions.includes(c))
  )
}

/** Phân quyền truy cập: ma trận permission + scope cho 5 nhóm Staff (Admin chỉ xem). */
export function AdminPermissionsPage() {
  const [params, setParams] = useSearchParams()
  const groupParam = params.get('group')
  const selected: PolicyGroup = isPolicyGroup(groupParam) ? groupParam : 'REVIEW'
  const view = params.get('view') === 'staff' ? 'staff' : 'group'

  const [policies, setPolicies] = useState<GroupPolicy[] | null>(null)
  const [staff, setStaff] = useState<AdminStaff[] | null>(null)
  const [drafts, setDrafts] = useState<Partial<Record<PolicyGroup, GroupPolicyUpdate>>>({})
  const [preview, setPreview] = useState<PolicyGroup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  // React Compiler tự ghi nhớ hàm này
  const clearNotice = () => setNotice(null)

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

  const saved = policies?.find((p) => p.group_code === selected)
  const value: GroupPolicyUpdate = drafts[selected] ?? (saved ? toUpdate(saved) : defaultPolicy(selected))
  const readOnly = selected === 'ADMIN' || !saved

  const dirty = useMemo(() => {
    const set = new Set<PolicyGroup>()
    for (const [g, d] of Object.entries(drafts) as [PolicyGroup, GroupPolicyUpdate][]) {
      const base = policies?.find((p) => p.group_code === g)
      if (base && !samePolicy(d, toUpdate(base))) set.add(g)
    }
    return set
  }, [drafts, policies])

  // Cảnh báo khi rời trang còn thay đổi chưa lưu
  useEffect(() => {
    if (dirty.size === 0) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  function patch(next: Partial<GroupPolicyUpdate>) {
    if (readOnly) return
    setDrafts((d) => ({ ...d, [selected]: { ...value, ...next } }))
  }

  function toggle(code: string) {
    patch({ permissions: value.permissions.includes(code) ? value.permissions.filter((c) => c !== code) : [...value.permissions, code] })
  }

  function setParam(key: string, v: string | undefined) {
    const sp = new URLSearchParams(params)
    if (v) sp.set(key, v)
    else sp.delete(key)
    setParams(sp)
  }

  async function saveAll() {
    setSaving(true)
    setError(null)
    const done: PolicyGroup[] = []
    try {
      for (const g of dirty) {
        const res = await adminStaffService.saveGroupPolicy(g, drafts[g]!)
        done.push(g)
        setPolicies((list) => list?.map((p) => (p.group_code === g ? res : p)) ?? list)
      }
      setNotice(`Đã lưu phân quyền cho ${done.map((g) => POLICY_META[g].name).join(', ')}. Quyền mới có hiệu lực khi nhân viên được cấp lại phiên (tối đa 15 phút).`)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setDrafts((d) => {
        const next = { ...d }
        for (const g of done) delete next[g]
        return next
      })
      setSaving(false)
    }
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
          {view === 'group' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={readOnly}
                onClick={() => setDrafts((d) => ({ ...d, [selected]: defaultPolicy(selected) }))}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-luna-text transition hover:bg-white/5 disabled:opacity-40"
              >
                <Icon name="restart_alt" className="text-base" />
                Khôi phục mặc định
              </button>
              {dirty.size > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setDrafts({})}
                  className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold text-luna-muted transition hover:text-luna-text"
                >
                  Huỷ thay đổi
                </button>
              )}
              <button type="button" disabled={dirty.size === 0 || saving} onClick={() => void saveAll()} className="nx-gold inline-flex min-h-10 items-center gap-2 px-4 disabled:opacity-50">
                <Icon name="save" className="text-base" />
                {saving ? 'Đang lưu…' : dirty.size > 0 ? `Lưu thay đổi (${dirty.size})` : 'Lưu thay đổi'}
              </button>
            </div>
          )}
        </div>
      </div>

      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="bm-ui-title flex flex-wrap items-center gap-3 text-[2rem] text-luna-text sm:text-[2.5rem]">
            Phân quyền truy cập
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-luna-primary">RBAC + Scope</span>
          </h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">
            Thiết lập vai trò, ma trận quyền hạn và phạm vi tác nghiệp (Scope) cho từng nhóm trong sàn đấu giá Luna Cyana.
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
            <dd className="mt-1 font-bold text-luna-primary">Độc quyền 2h / task</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-luna-muted">Trạng thái audit</dt>
            <dd className="mt-1 flex items-center gap-1.5 font-semibold text-luna-primary">
              <span aria-hidden className="size-1.5 rounded-full bg-luna-primary" /> Ghi nhận thời gian thực
            </dd>
          </div>
        </dl>
      </header>

      <Notice message={notice} onClose={clearNotice} />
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
          <GroupList policies={policies} selected={selected} dirty={dirty} onSelect={(g) => setParam('group', g)} onPreview={setPreview} />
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
            <ScopeCard group={selected} value={value} readOnly={readOnly} onChange={patch} />
            <PermissionSectionCard index="01" title="Hàng đợi & quy trình xử lý" section="QUEUE" group={selected} value={value} readOnly={readOnly} onToggle={toggle} />
            {selected !== 'ADMIN' && <ConcurrencyCard value={value.max_concurrent_tasks} readOnly={readOnly} onChange={(n) => patch({ max_concurrent_tasks: n })} />}
            <PermissionSectionCard
              index="03"
              title="Tra cứu & báo cáo"
              section="LOOKUP"
              group={selected}
              value={value}
              readOnly={readOnly}
              showForeign={['REPORT.REVENUE.VIEW', 'PAYOUT.VIEW']}
              onToggle={toggle}
            />
            {selected === 'ADMIN' && <PermissionSectionCard index="04" title="Quyền chỉ Admin" section="ADMIN" group={selected} value={value} readOnly onToggle={toggle} />}
            <LeaseCard group={selected} />
          </div>
        )}
      </div>
    </div>
  )
}
