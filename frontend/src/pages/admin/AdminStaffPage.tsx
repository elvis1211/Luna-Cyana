import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/common/Icon'
import { Pagination } from '../../components/common/Pagination'
import { Avatar, LockStaffDialog, Notice, StaffGroupsDialog } from '../../components/admin/staffAdminUi'
import {
  GROUP_CHIP,
  GROUP_META,
  GROUP_ORDER,
  GROUP_PERMISSIONS,
  SCOPE_LABEL,
  adminCard,
  adminPill,
  isStaffGroup,
  staffName,
  timeAgo,
} from '../../components/admin/staffAdminConfig'
import { useNow } from '../../hooks/useNow'
import { getErrorMessage } from '../../services/apiError'
import { adminStaffService } from '../../services/adminStaffService'
import type { AdminStaff, AdminStaffList, AdminStaffSummary, StaffStatusFilter } from '../../types/adminStaff'
import type { StaffGroupCode } from '../../types/user'
import { formatCount, pad2 } from '../../utils/format'
import { ADMIN_PATHS } from '../../utils/adminPaths'

const PAGE_SIZE = 7

/** Nhãn tab nhóm ngắn như mockup */
const TAB_LABEL: Record<StaffGroupCode, string> = {
  SUPPORT: 'CSKH',
  REVIEW: 'Kiểm duyệt',
  AUCTION: 'Đấu giá',
  OPERATIONS: 'Vận hành',
  FINANCE: 'Tài chính',
}
const TAB_ORDER: StaffGroupCode[] = ['SUPPORT', 'REVIEW', 'AUCTION', 'OPERATIONS', 'FINANCE']

type Pending = { kind: 'groups' | 'lock'; person: AdminStaff } | null

function StatCard({ label, value, icon, tone = 'plain', live = false }: { label: string; value: number | undefined; icon: string; tone?: 'plain' | 'cyan' | 'coral'; live?: boolean }) {
  const valueCls = tone === 'coral' ? 'text-luna-danger' : 'text-luna-text'
  const iconCls =
    tone === 'coral'
      ? 'border-luna-danger/40 bg-luna-danger-fill/60 text-luna-danger'
      : tone === 'cyan'
        ? 'border-luna-primary/30 bg-luna-primary/10 text-luna-primary'
        : 'border-white/10 bg-luna-card text-luna-text'
  return (
    <div className={`${adminCard} flex items-center justify-between gap-4 p-5`}>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-luna-body">{label}</p>
        {value === undefined ? (
          <span className="mt-2 inline-block h-8 w-14 animate-pulse rounded-md bg-white/5" />
        ) : (
          <p className={`mt-1 flex items-center gap-2 text-[2rem] font-bold leading-tight tabular-nums ${valueCls}`}>
            {tone === 'coral' ? pad2(value) : formatCount(value)}
            {live && <span aria-hidden className="size-2 rounded-full bg-luna-primary shadow-[0_0_0_4px_rgb(116_220_229/0.18)]" />}
          </p>
        )}
      </div>
      <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-xl border ${iconCls}`}>
        <Icon name={icon} className="text-2xl" />
      </span>
    </div>
  )
}

function Chip({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center rounded-md border px-2.5 py-1 text-xs font-semibold tracking-wide ${className}`}>{children}</span>
}

function StatusPill({ person }: { person: AdminStaff }) {
  if (person.is_locked) {
    return (
      <span className={`${adminPill} whitespace-nowrap border-luna-danger/50 bg-luna-danger-fill/60 text-luna-danger`}>
        <Icon name="lock" className="text-sm!" />
        Tạm khoá
      </span>
    )
  }
  return (
    <span className={`${adminPill} whitespace-nowrap border-luna-primary/40 bg-luna-primary/5 text-luna-primary`}>
      <Icon name={person.is_online ? 'radio_button_checked' : 'check_circle'} className="text-sm!" />
      {person.is_online ? 'Trực tuyến' : 'Hoạt động'}
    </span>
  )
}

const iconBtn =
  'grid size-10 place-items-center rounded-lg text-luna-body transition hover:bg-white/5 hover:text-luna-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-luna-primary/60'

/** Phân quyền 3 lớp: bấm để xem quyền của từng nhóm */
function PolicyPanel() {
  const [open, setOpen] = useState(false)
  return (
    <section className={`${adminCard} p-5 sm:p-6`}>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-luna-card text-luna-text">
            <Icon name="shield" className="text-2xl" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-luna-text">Phân quyền theo 3 lớp: Role → Nhóm Staff → Permission + Scope</h2>
            <p className="mt-1 text-sm text-luna-muted">Hệ thống kiểm tra theo permission, không theo tên nhóm. Mỗi nhóm chỉ thấy hàng đợi của riêng mình.</p>
          </div>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="policy-detail"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-lg border border-luna-primary/40 px-4 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10 md:self-auto"
        >
          {open ? 'Thu gọn chính sách' : 'Xem chính sách phân quyền'}
          <Icon name={open ? 'expand_less' : 'arrow_forward'} className="text-base" />
        </button>
      </div>
      {open && (
        <dl id="policy-detail" className="mt-5 grid gap-3 border-t border-white/5 pt-5 md:grid-cols-2 xl:grid-cols-3">
          {GROUP_ORDER.map((g) => (
            <div key={g} className="rounded-xl border border-white/5 bg-luna-bg p-4">
              <dt className="flex items-center gap-2">
                <Chip className={GROUP_CHIP[g]}>{g}</Chip>
                <span className="text-sm font-semibold text-luna-text">{GROUP_META[g].label}</span>
              </dt>
              <dd className="mt-3 flex flex-wrap gap-1.5">
                {GROUP_PERMISSIONS[g].map((p) => (
                  <span key={p} className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-luna-body">
                    {p}
                  </span>
                ))}
              </dd>
            </div>
          ))}
          <div className="rounded-xl border border-luna-primary/20 bg-luna-primary/5 p-4">
            <dt className="flex items-center gap-2">
              <Chip className="border-luna-primary/50 bg-luna-primary text-luna-on-primary">ADMIN</Chip>
              <span className="text-sm font-semibold text-luna-text">Quản trị viên</span>
            </dt>
            <dd className="mt-3 text-sm text-luna-body">
              Toàn bộ quyền. Chỉ Admin có <span className="font-mono text-xs">TASK.REASSIGN</span>, <span className="font-mono text-xs">STAFF_GROUP.MANAGE</span>,{' '}
              <span className="font-mono text-xs">AUDIT_LOG.VIEW</span>.
            </dd>
          </div>
        </dl>
      )}
    </section>
  )
}

/** Quản lý tài khoản Staff của 5 nhóm: lọc, đổi nhóm, tạm khoá / mở khoá. */
export function AdminStaffPage() {
  const [params, setParams] = useSearchParams()
  const groupParam = params.get('group')
  const group = isStaffGroup(groupParam) ? groupParam : undefined
  const statusParam = params.get('status')
  const status: StaffStatusFilter | undefined = statusParam === 'ACTIVE' || statusParam === 'LOCKED' ? statusParam : undefined
  const keyword = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [draft, setDraft] = useState(keyword)
  const [data, setData] = useState<AdminStaffList | null>(null)
  const [summary, setSummary] = useState<AdminStaffSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [pending, setPending] = useState<Pending>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const now = useNow(60_000)
  const clearNotice = useCallback(() => setNotice(null), [])
  const closeDialog = useCallback(() => {
    setPending(null)
    setActionError(null)
  }, [])

  useEffect(() => {
    let active = true
    adminStaffService
      .listStaff({ group, status, keyword: keyword || undefined, page, size: PAGE_SIZE })
      .then((next) => {
        if (!active) return
        setData(next)
        setError(null)
      })
      .catch((cause) => active && setError(getErrorMessage(cause)))
    return () => {
      active = false
    }
  }, [group, status, keyword, page, tick])

  useEffect(() => {
    let active = true
    // Bộ đếm là API đề xuất: thiếu thì để trống, không chặn danh sách
    adminStaffService
      .getStaffSummary()
      .then((next) => active && setSummary(next))
      .catch(() => active && setSummary(null))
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

  function search(e: FormEvent) {
    e.preventDefault()
    update({ q: draft.trim() || undefined, page: undefined })
  }

  async function run(action: () => Promise<{ released_tasks: number }>, message: string) {
    setBusy(true)
    setActionError(null)
    try {
      const res = await action()
      setPending(null)
      setNotice(message + (res.released_tasks ? ` ${res.released_tasks} task đang xử lý đã được thu hồi về hàng đợi.` : ''))
      setTick((t) => t + 1)
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const pg = data?.pagination
  const from = pg && pg.total_items ? (pg.page - 1) * pg.size + 1 : 0
  const to = pg ? Math.min(pg.page * pg.size, pg.total_items) : 0
  const tabs: { id: StaffGroupCode | undefined; label: string }[] = [{ id: undefined, label: 'Tất cả' }, ...TAB_ORDER.map((g) => ({ id: g, label: TAB_LABEL[g] }))]

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <nav aria-label="Breadcrumb" className="text-xs font-semibold uppercase tracking-[0.12em] text-luna-muted">
            <Link to={ADMIN_PATHS.dashboard} className="hover:text-luna-text">Bảng điều khiển</Link>
            <span aria-hidden className="mx-1.5">/</span>
            <span className="text-luna-primary">Nhân viên</span>
          </nav>
          <h1 className="bm-ui-title mt-2 text-[2rem] text-luna-text sm:text-[2.5rem]">Quản lý nhân viên</h1>
          <p className="mt-1 max-w-2xl text-base text-luna-body">Danh sách tài khoản nội bộ và cấp phát tài khoản cho các nhóm tác nghiệp toàn sàn.</p>
        </div>
        <Link to={ADMIN_PATHS.createStaff} className="nx-gold inline-flex min-h-11 shrink-0 items-center gap-2 self-start px-5">
          <Icon name="person_add" className="text-lg" />
          Thêm nhân viên mới
        </Link>
      </header>

      <section aria-label="Thống kê nhân sự" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tổng nhân sự" value={summary?.total} icon="group" />
        <StatCard label="Đang trực tuyến" value={summary?.online} icon="sensors" live />
        <StatCard label="Hoạt động" value={summary?.active} icon="verified_user" tone="cyan" />
        <StatCard label="Tạm khoá" value={summary?.locked} icon="lock" tone="coral" />
      </section>

      <Notice message={notice} onClose={clearNotice} />

      <section aria-label="Bộ lọc" className={`${adminCard} flex flex-col gap-3 p-4 lg:flex-row lg:items-center`}>
        <form role="search" onSubmit={search} className="relative w-full lg:max-w-sm">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-luna-muted" />
          <input
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={100}
            aria-label="Tìm nhân viên"
            placeholder="Tìm theo tên, email…"
            className="h-11 w-full rounded-lg border border-white/10 bg-luna-bg pl-10 pr-3 text-sm text-luna-text placeholder:text-luna-muted focus:border-luna-primary/60 focus:outline-none"
          />
        </form>
        <div role="tablist" aria-label="Lọc theo nhóm" className="flex flex-1 flex-wrap gap-1">
          {tabs.map((tab) => {
            const active = tab.id === group
            return (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => update({ group: tab.id, page: undefined })}
                className={`min-h-10 rounded-lg px-3.5 text-sm font-semibold transition ${
                  active ? 'bg-luna-primary text-luna-on-primary' : 'text-luna-body hover:bg-white/5 hover:text-luna-text'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
        <select
          aria-label="Lọc theo trạng thái"
          value={status ?? ''}
          onChange={(e) => update({ status: e.target.value || undefined, page: undefined })}
          className="h-11 rounded-lg border border-white/10 bg-luna-bg px-3 text-sm text-luna-text focus:border-luna-primary/60 focus:outline-none [color-scheme:dark] lg:w-52"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Hoạt động</option>
          <option value="LOCKED">Tạm khoá</option>
        </select>
      </section>

      <section aria-label="Danh sách nhân viên" className={`${adminCard} flex min-w-0 flex-col overflow-hidden`}>
        {error && (
          <p role="alert" className="m-5 flex flex-wrap items-center gap-3 rounded-xl border border-luna-danger/40 bg-luna-danger-fill/70 px-4 py-3 text-sm text-luna-danger">
            Không tải được danh sách nhân viên. {error}
            <button type="button" onClick={() => setTick((t) => t + 1)} className="font-semibold underline underline-offset-4">
              Thử lại
            </button>
          </p>
        )}

        {!data && !error && (
          <div className="flex flex-col gap-3 p-5">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-white/[0.03]" />
            ))}
          </div>
        )}

        {data && data.data.length === 0 && (
          <p className="flex flex-col items-center gap-2 py-16 text-center text-sm text-luna-muted">
            <Icon name="person_search" className="text-3xl text-luna-muted" />
            Không có nhân viên nào khớp bộ lọc.
          </p>
        )}

        {data && data.data.length > 0 && (
          <ul className="flex flex-col md:hidden">
            {data.data.map((person) => {
              const name = staffName(person)
              return (
                <li key={person.user_id} className={`flex flex-col gap-3 border-b border-white/5 p-5 last:border-b-0 ${person.is_locked ? 'bg-luna-danger-fill/15' : ''}`}>
                  <div className="flex items-start gap-3">
                    <Avatar name={name} locked={person.is_locked} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-medium text-luna-text">{name}</p>
                      <p className="truncate text-sm text-luna-muted">{person.user_mail}</p>
                    </div>
                    <StatusPill person={person} />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {person.staff_groups.map((g) => (
                      <Chip key={g} className={GROUP_CHIP[g]}>
                        {g}
                      </Chip>
                    ))}
                  </div>
                  <p className="text-sm text-luna-body">
                    {person.position ?? 'Chưa có chức danh'} · {SCOPE_LABEL[person.scope ?? 'ASSIGNED']}
                    {person.last_login_at && <> · Đăng nhập {timeAgo(person.last_login_at, now)}</>}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPending({ kind: 'groups', person })}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text"
                    >
                      <Icon name="edit" className="text-base" />
                      Đổi nhóm
                    </button>
                    <button
                      type="button"
                      onClick={() => setPending({ kind: 'lock', person })}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text"
                    >
                      <Icon name={person.is_locked ? 'lock_open' : 'lock'} className="text-base" />
                      {person.is_locked ? 'Mở khoá' : 'Tạm khoá'}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {data && data.data.length > 0 && (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[1040px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/5 bg-luna-bg/60 text-xs font-semibold uppercase tracking-[0.08em] text-luna-body">
                  <th scope="col" className="py-4 pl-6 pr-4 font-semibold">Họ và tên</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Role</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Nhóm Staff</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Chức danh</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Scope</th>
                  <th scope="col" className="px-3 py-4 font-semibold">Trạng thái</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-4 font-semibold">Đăng nhập cuối</th>
                  <th scope="col" className="py-4 pl-3 pr-6 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((person) => {
                  const name = staffName(person)
                  return (
                    <tr key={person.user_id} className={`border-b border-white/5 last:border-b-0 ${person.is_locked ? 'bg-luna-danger-fill/15' : ''}`}>
                      <td className="py-4 pl-6 pr-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={name} locked={person.is_locked} />
                          <div className="min-w-0">
                            <p className="truncate text-base font-medium text-luna-text">{name}</p>
                            <p className="truncate text-sm text-luna-muted">{person.user_mail}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-4">
                        <Chip className="border-white/10 bg-luna-card text-luna-text">STAFF</Chip>
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex flex-wrap gap-1.5" title={person.staff_groups.map((g) => GROUP_META[g].label).join(', ')}>
                          {person.staff_groups.map((g) => (
                            <Chip key={g} className={GROUP_CHIP[g]}>
                              {g}
                            </Chip>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-4 text-sm text-luna-text">{person.position ?? <span className="text-luna-muted">—</span>}</td>
                      <td className="px-3 py-4 text-sm text-luna-body">{SCOPE_LABEL[person.scope ?? 'ASSIGNED']}</td>
                      <td className="px-3 py-4">
                        <StatusPill person={person} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-sm text-luna-body">
                        {person.last_login_at === undefined ? '—' : person.last_login_at === null ? 'Chưa đăng nhập' : timeAgo(person.last_login_at, now)}
                      </td>
                      <td className="py-4 pl-3 pr-6">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => setPending({ kind: 'groups', person })} aria-label={`Đổi nhóm của ${name}`} title="Đổi nhóm" className={iconBtn}>
                            <Icon name="edit" className="text-xl" />
                          </button>
                          {person.is_locked ? (
                            <button
                              type="button"
                              onClick={() => setPending({ kind: 'lock', person })}
                              className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-luna-card px-3 text-sm font-semibold text-luna-text transition hover:border-luna-primary/40 hover:text-luna-primary"
                            >
                              <Icon name="lock_open" className="text-base" />
                              Mở khoá
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPending({ kind: 'lock', person })}
                              aria-label={`Tạm khoá ${name}`}
                              title="Tạm khoá"
                              className={`${iconBtn} hover:text-luna-danger`}
                            >
                              <Icon name="lock" className="text-xl" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {pg && pg.total_items > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 px-6 py-4">
            <p className="text-sm text-luna-body">
              Hiển thị <b className="text-luna-text">{from}</b> – <b className="text-luna-text">{to}</b> trong số <b className="text-luna-text">{pg.total_items}</b> nhân viên
            </p>
            <Pagination page={pg.page} totalPages={pg.total_pages} onChange={(p) => update({ page: String(p) })} />
          </div>
        )}
      </section>

      <PolicyPanel />

      {pending?.kind === 'groups' && (
        <StaffGroupsDialog
          person={pending.person}
          busy={busy}
          error={actionError}
          onCancel={closeDialog}
          onConfirm={(groups) =>
            void run(() => adminStaffService.setStaffGroups(pending.person.user_id, groups), `Đã cập nhật nhóm cho ${staffName(pending.person)}.`)
          }
        />
      )}
      {pending?.kind === 'lock' && (
        <LockStaffDialog
          person={pending.person}
          busy={busy}
          error={actionError}
          onCancel={closeDialog}
          onConfirm={(reason) =>
            void run(
              () => adminStaffService.setStaffLocked(pending.person.user_id, !pending.person.is_locked, reason || undefined),
              pending.person.is_locked ? `Đã mở khoá ${staffName(pending.person)}.` : `Đã tạm khoá ${staffName(pending.person)}.`,
            )
          }
        />
      )}
    </div>
  )
}
