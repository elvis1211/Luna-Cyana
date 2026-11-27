import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { POLICY_ORDER } from '../../components/admin/permissionCatalog'
import { GroupDetail, GroupList, PermissionMatrix, StaffEffectivePanel } from '../../components/admin/PermissionPanels'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService, listAllStaff } from '../../services/adminStaffService'
import type { AdminStaff } from '../../types/adminStaff'
import type { GroupPolicy, PolicyGroup } from '../../types/permission'

const isPolicyGroup = (v: string | null): v is PolicyGroup => POLICY_ORDER.includes(v as PolicyGroup)

type View = 'group' | 'matrix' | 'staff'
const VIEWS: { id: View; label: string }[] = [
  { id: 'group', label: 'Theo nhóm' },
  { id: 'matrix', label: 'Ma trận tổng quan' },
  { id: 'staff', label: 'Theo nhân viên' },
]

/** Phân quyền truy cập: ma trận permission + scope cho 5 nhóm Staff và Admin. Admin chỉ xem (đặc tả v0.8, quyết định 23). */
export function AdminPermissionsPage() {
  const [params, setParams] = useSearchParams()
  const groupParam = params.get('group')
  const selected: PolicyGroup = isPolicyGroup(groupParam) ? groupParam : 'REVIEW'
  const viewParam = params.get('view')
  const view: View = viewParam === 'staff' || viewParam === 'matrix' ? viewParam : 'group'

  const [policies, setPolicies] = useState<GroupPolicy[] | null>(null)
  const [staff, setStaff] = useState<AdminStaff[] | null>(null)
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

  function update(next: Record<string, string | undefined>) {
    const sp = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    setParams(sp)
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="flex flex-wrap items-center gap-3 text-3xl font-semibold text-luna-text sm:text-4xl">
          Phân quyền truy cập
          <span className="rounded-sm border border-luna-line px-2 py-0.5 text-xs font-medium text-luna-body">Chỉ xem</span>
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-luna-body">
          Vai trò, quyền hạn và phạm vi tác nghiệp của từng nhóm. Hệ thống kiểm tra theo permission, không theo tên nhóm; quyền mới có hiệu lực khi nhân viên được cấp lại
          phiên (tối đa 15 phút). Ma trận quyền Staff không sửa trên giao diện theo đặc tả v0.8.
        </p>
      </header>

      <nav aria-label="Chế độ xem" className="flex gap-1 overflow-x-auto [scrollbar-width:none] shadow-[inset_0_-1px_0_var(--color-luna-line)]">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={view === v.id}
            onClick={() => update({ view: v.id === 'group' ? undefined : v.id })}
            className={`inline-flex h-10 shrink-0 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors ${
              view === v.id ? 'border-luna-primary text-luna-text' : 'border-transparent text-luna-body hover:text-luna-text'
            }`}
          >
            {v.label}
          </button>
        ))}
      </nav>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-luna-danger/40 bg-luna-danger-fill/60 px-4 py-2.5 text-sm text-luna-danger">
          <span>{error}</span>
          <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
            Thử lại
          </button>
        </div>
      )}

      {view === 'group' && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <div className="lg:sticky lg:top-24">
            <GroupList policies={policies} selected={selected} onSelect={(g) => update({ group: g })} />
          </div>
          <GroupDetail group={selected} policy={policies?.find((p) => p.group_code === selected)} />
        </div>
      )}

      {view === 'matrix' && <PermissionMatrix policies={policies} onOpenGroup={(g) => update({ view: undefined, group: g })} />}

      {view === 'staff' && <StaffEffectivePanel staff={staff} policies={policies} />}
    </div>
  )
}
