import { useEffect, useState } from 'react'
import { adminCard } from '../../components/admin/staffAdminConfig'
import { getErrorMessage } from '../../services/apiError'
import * as adminV08 from '../../services/api/adminV08Api'
import type { AdminReputationUser } from '../../services/api/adminV08Api'
import type { ReputationAppeal } from '../../services/api/staffV08Api'
import { formatViDateTime } from '../../utils/format'

const LEVEL: Record<AdminReputationUser['level'], { label: string; cls: string }> = {
  NORMAL: { label: 'Bình thường', cls: 'text-luna-success' },
  WARNING: { label: 'Cảnh báo', cls: 'text-luna-primary-soft' },
  RESTRICTED: { label: 'Hạn chế', cls: 'text-luna-danger' },
  LOCKED: { label: 'Khoá', cls: 'text-luna-danger' },
}

type Action = { kind: 'adjust' | 'unlock'; user: AdminReputationUser } | null

/**
 * Điểm uy tín (v0.8 mục 8.4): Admin chỉnh điểm thủ công kèm lý do, mở khoá tài khoản bị khoá tự động (bắt buộc đặt điểm từ 20),
 * duyệt khiếu nại điểm do Support đề xuất. Mọi thao tác ghi vào sổ điểm.
 */
export function AdminReputationPage() {
  const [tab, setTab] = useState<'users' | 'appeals'>('appeals')
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Điểm uy tín</h1>
        <p className="mt-1 text-sm text-luna-body">Dưới 50 bị hạn chế, dưới 20 tự khoá. Mở khoá phải đặt điểm từ 20 trở lên.</p>
      </header>
      <div className="flex gap-2">
        {([['appeals', 'Khiếu nại điểm'], ['users', 'Người dùng']] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === k ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body'}`}>{l}</button>
        ))}
      </div>
      {tab === 'appeals' ? <Appeals /> : <Users />}
    </div>
  )
}

function Appeals() {
  const [status, setStatus] = useState('PENDING_ADMIN')
  const [rows, setRows] = useState<ReputationAppeal[] | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    adminV08.adminAppeals(status || undefined).then((r) => { if (alive) setRows(r.data) }).catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [status, tick])

  const decide = async (a: ReputationAppeal, approve: boolean) => {
    const note = (notes[a.appeal_id] ?? '').trim()
    setBusy(a.appeal_id)
    setError('')
    try {
      await (approve ? adminV08.approveAppeal(a.appeal_id, note) : adminV08.rejectAppeal(a.appeal_id, note))
      setTick((t) => t + 1)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {([['PENDING_ADMIN', 'Chờ duyệt'], ['PENDING_SUPPORT', 'Chờ Support'], ['APPROVED', 'Đã chấp nhận'], ['REJECTED', 'Đã từ chối'], ['', 'Tất cả']] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setStatus(k); setRows(null) }} className={`rounded-full border px-3 py-1 text-xs font-semibold ${status === k ? 'border-luna-primary/60 bg-luna-card text-luna-text' : 'border-transparent text-luna-body'}`}>{l}</button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows ? <div className={`${adminCard} h-32 animate-pulse`} /> : rows.length === 0 ? <p className={`${adminCard} p-6 text-sm text-luna-muted`}>Không có khiếu nại nào.</p> : rows.map((a) => (
        <article key={a.appeal_id} className={`${adminCard} flex flex-col gap-2 p-5 text-sm`}>
          <p className="flex flex-wrap justify-between gap-2">
            <span className="font-semibold text-luna-text">{a.user?.name ?? '—'} ({a.role}) <span className="luna-num text-xs font-normal text-luna-muted">{a.appeal_id}</span></span>
            <span className="text-xs text-luna-muted">Điểm hiện tại {a.user?.current_score ?? '—'} · gửi {formatViDateTime(a.created_at)}</span>
          </p>
          <p className="rounded-lg bg-luna-bg p-3 text-luna-body"><b className="text-luna-danger">{a.deduction.delta}</b> · {a.deduction.reason}</p>
          <p className="text-luna-text">“{a.reason}”</p>
          {a.support && <p className="text-xs text-luna-body">Support ({a.support.by ?? '—'}) đề xuất <b>{a.support.recommendation === 'ACCEPT' ? 'chấp nhận' : 'từ chối'}</b>: {a.support.note}</p>}
          {a.decision && <p className="text-xs text-luna-body">Quyết định: {a.decision.verdict} · {a.decision.note ?? ''}</p>}
          {a.status === 'PENDING_ADMIN' && (
            <div className="flex flex-col gap-2">
              <input aria-label="Ghi chú" placeholder="Ghi chú (bắt buộc khi từ chối)" value={notes[a.appeal_id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [a.appeal_id]: e.target.value }))}
                className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
              <div className="flex gap-2">
                <button type="button" disabled={busy === a.appeal_id} onClick={() => void decide(a, true)} className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">Chấp nhận, hoàn điểm</button>
                <button type="button" disabled={busy === a.appeal_id || !(notes[a.appeal_id] ?? '').trim()} onClick={() => void decide(a, false)} className="rounded-lg border border-luna-danger/50 px-3 py-1.5 text-sm text-luna-danger disabled:opacity-50">Từ chối</button>
              </div>
            </div>
          )}
        </article>
      ))}
    </section>
  )
}

function Users() {
  const [level, setLevel] = useState('')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<AdminReputationUser[] | null>(null)
  const [action, setAction] = useState<Action>(null)
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    adminV08.reputationUsers({ level: level || undefined, q: q.trim() || undefined, size: 100 })
      .then((r) => { if (alive) setRows(r.data) }).catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [level, q, tick])

  const submit = async () => {
    if (!action || !reason.trim()) return
    const n = Number(value)
    setBusy(true)
    setError('')
    try {
      if (action.kind === 'adjust') await adminV08.adjustScore(action.user.user_id, action.user.role, n, reason.trim())
      else await adminV08.unlockUser(action.user.user_id, action.user.role, n, reason.trim())
      setNotice(action.kind === 'adjust' ? 'Đã chỉnh điểm.' : 'Đã mở khoá tài khoản.')
      setAction(null)
      setValue('')
      setReason('')
      setTick((t) => t + 1)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const invalid = action?.kind === 'unlock' ? !(Number(value) >= 20 && Number(value) <= 100) : !Number(value)

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Tìm người dùng" placeholder="Tên hoặc email" value={q} onChange={(e) => setQ(e.target.value)} className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
        <select aria-label="Cấp độ" value={level} onChange={(e) => setLevel(e.target.value)} className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text">
          <option value="">Mọi cấp độ</option>
          {Object.entries(LEVEL).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>
      {notice && <p role="status" className="text-sm text-luna-success">{notice}</p>}
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows ? <div className={`${adminCard} h-32 animate-pulse`} /> : (
        <div className={`${adminCard} overflow-x-auto p-2`}>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-luna-body"><tr><th className="p-3">Người dùng</th><th className="p-3">Vai trò</th><th className="p-3 text-right">Điểm</th><th className="p-3">Cấp độ</th><th className="p-3" /></tr></thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((u) => (
                <tr key={`${u.user_id}-${u.role}`}>
                  <td className="p-3"><span className="block font-semibold text-luna-text">{u.name}</span><span className="text-xs text-luna-muted">{u.email}</span></td>
                  <td className="p-3 text-luna-body">{u.role}</td>
                  <td className="p-3 text-right font-bold text-luna-text">{u.score}</td>
                  <td className={`p-3 font-semibold ${LEVEL[u.level].cls}`}>{LEVEL[u.level].label}{u.is_locked ? ' · đang khoá' : ''}</td>
                  <td className="p-3 text-right">
                    <button type="button" onClick={() => { setAction({ kind: 'adjust', user: u }); setValue(''); setReason('') }} className="mr-2 text-xs text-luna-primary underline">Chỉnh điểm</button>
                    {u.is_locked && <button type="button" onClick={() => { setAction({ kind: 'unlock', user: u }); setValue('20'); setReason('') }} className="text-xs text-luna-primary underline">Mở khoá</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {action && (
        <div className={`${adminCard} flex flex-col gap-2 border-luna-primary/30 p-5`}>
          <p className="text-sm font-semibold text-luna-text">{action.kind === 'adjust' ? 'Chỉnh điểm' : 'Mở khoá'} {action.user.name} ({action.user.role}) · hiện {action.user.score}</p>
          <label className="text-xs text-luna-muted">{action.kind === 'adjust' ? 'Số điểm cộng / trừ (vd. -5, 10)' : 'Điểm mới (20 đến 100)'}
            <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d-]/g, ''))} className="mt-1 block w-40 rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
          </label>
          <textarea aria-label="Lý do" rows={2} placeholder="Lý do (bắt buộc, ghi vào sổ điểm)" value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text" />
          <div className="flex gap-2">
            <button type="button" onClick={() => setAction(null)} className="rounded-lg border border-luna-line px-3 py-1.5 text-sm text-luna-body">Huỷ</button>
            <button type="button" disabled={busy || invalid || !reason.trim()} onClick={() => void submit()} className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">Lưu</button>
          </div>
        </div>
      )}
    </section>
  )
}
