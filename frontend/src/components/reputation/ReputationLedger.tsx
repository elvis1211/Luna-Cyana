import { useEffect, useState } from 'react'
import { Pill } from '../buyer/BuyerUi'
import type { PillTone } from '../buyer/BuyerUi'
import { btnGhost, btnPrimary } from '../buyer/buyerStyles'
import { Icon } from '../common/Icon'
import { accountV08Service } from '../../services/accountV08Service'
import type { MyAppeal, ReputationLevel, ReputationMe } from '../../services/api/accountV08Api'
import { getErrorMessage } from '../../services/apiError'
import { useNow } from '../../hooks/useNow'

const at = (iso: string) => new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })

const LEVEL_META: Record<ReputationLevel, { label: string; tone: PillTone }> = {
  NORMAL: { label: 'Bình thường', tone: 'ok' },
  WARNING: { label: 'Cảnh báo', tone: 'warn' },
  RESTRICTED: { label: 'Bị hạn chế', tone: 'alert' },
  LOCKED: { label: 'Bị khoá', tone: 'alert' },
}

const APPEAL_STATUS: Record<MyAppeal['status'], string> = {
  PENDING_SUPPORT: 'Chờ hỗ trợ xem xét', PENDING_ADMIN: 'Chờ Admin duyệt', APPROVED: 'Đã hoàn điểm', REJECTED: 'Không được chấp nhận',
}

/**
 * Sổ điểm uy tín của chính mình theo vai trò (v0.8 mục 8): điểm, cấp độ, từng lần cộng/trừ và khiếu nại một lần bị trừ trong 7 ngày
 * (hỗ trợ đề xuất, Admin duyệt; được chấp nhận thì ghi dòng đảo, không xoá dòng cũ).
 */
export function ReputationLedger({ role }: { role: 'BUYER' | 'SELLER' }) {
  const [data, setData] = useState<ReputationMe | null>(null)
  const [appeals, setAppeals] = useState<MyAppeal[]>([])
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tick, setTick] = useState(0)
  const now = useNow(60_000)

  useEffect(() => {
    let alive = true
    Promise.all([accountV08Service.reputationMe(role, page, 10), accountV08Service.myAppeals().catch(() => ({ data: [] as MyAppeal[] }))])
      .then(([d, a]) => { if (alive) { setData(d); setAppeals(a.data.filter((x) => x.role === role)) } })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [role, page, tick])

  const submit = async (historyId: string) => {
    if (!reason.trim()) return
    setBusy(true)
    setError('')
    try {
      await accountV08Service.createAppeal(historyId, reason.trim())
      setOpen(null)
      setReason('')
      setNotice('Đã gửi khiếu nại. Bộ phận hỗ trợ sẽ xem xét và chuyển Admin duyệt.')
      setTick((t) => t + 1)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (!data) return error ? <p role="alert" className="text-sm text-luna-danger">{error}</p> : <div className="h-40 rounded-luna bg-luna-elevated/50 motion-safe:animate-pulse" aria-busy="true" />
  const score = data.scores.find((s) => s.role === role)
  const appealed = new Set(appeals.map((a) => a.deduction.history_id))
  const totalPages = data.pagination.total_pages

  return (
    <section className="flex flex-col gap-4 rounded-luna border border-luna-line bg-luna-elevated/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-luna-text"><Icon name="history" className="text-xl text-luna-primary" />Sổ điểm uy tín</h2>
        {score && (
          <span className="flex items-center gap-2">
            <span className="luna-num text-2xl font-bold text-luna-primary">{score.score}</span>
            <Pill tone={LEVEL_META[score.level].tone}>{LEVEL_META[score.level].label}</Pill>
          </span>
        )}
      </div>
      {score?.level === 'RESTRICTED' && <p className="rounded-luna-sm border border-luna-danger/40 bg-luna-danger-fill/40 p-3 text-xs text-luna-danger">Điểm dưới 50: {role === 'BUYER' ? 'không đặt giá, đặt giá tự động hay Mua ngay được.' : 'không đăng sản phẩm mới, gửi duyệt hay ký gửi mới được.'} Đơn và phiên đang chạy vẫn phải hoàn tất.</p>}
      {data.history.length === 0 ? <p className="text-sm text-luna-body">Chưa có biến động điểm.</p> : (
        <ul className="divide-y divide-luna-line/60">
          {data.history.map((h) => {
            const canAppeal = h.delta < 0 && !!h.appealable_until && Date.parse(h.appealable_until) > now && !appealed.has(h.history_id)
            return (
              <li key={h.history_id} className="flex flex-col gap-2 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="block text-luna-text">{h.reason}</span>
                    <span className="luna-num block text-xs text-luna-body">{at(h.created_at)}{h.reference_id ? ` · ${h.reference_id}` : ''} · {h.score_before} → {h.score_after}</span>
                  </span>
                  <span className={`luna-num font-bold ${h.delta >= 0 ? 'text-luna-success' : 'text-luna-danger'}`}>{h.delta > 0 ? '+' : ''}{h.delta}</span>
                </div>
                {appealed.has(h.history_id) && <span className="text-xs text-luna-body">Đã khiếu nại: {APPEAL_STATUS[appeals.find((a) => a.deduction.history_id === h.history_id)!.status]}</span>}
                {canAppeal && (open === h.history_id ? (
                  <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void submit(h.history_id) }}>
                    <textarea aria-label="Lý do khiếu nại" rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Vì sao bạn cho rằng lần trừ điểm này chưa đúng?"
                      className="rounded-luna-sm border border-luna-line bg-luna-input px-3 py-2 text-sm text-luna-input-ink outline-none focus:border-luna-primary" />
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setOpen(null)} className={btnGhost}>Đóng</button>
                      <button type="submit" disabled={busy || !reason.trim()} className={btnPrimary}>Gửi khiếu nại</button>
                    </div>
                  </form>
                ) : (
                  <button type="button" onClick={() => { setOpen(h.history_id); setReason('') }} className="self-start text-xs font-semibold text-luna-primary hover:underline">
                    Khiếu nại (hạn {at(h.appealable_until!)})
                  </button>
                ))}
              </li>
            )
          })}
        </ul>
      )}
      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btnGhost}>Trước</button>
          <span className="luna-num text-luna-body">{page}/{totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className={btnGhost}>Sau</button>
        </div>
      )}
      {notice && <p role="status" className="text-xs text-luna-success">{notice}</p>}
      {error && <p role="alert" className="text-xs text-luna-danger">{error}</p>}
    </section>
  )
}
