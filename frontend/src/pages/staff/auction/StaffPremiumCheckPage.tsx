import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../../../components/common/Icon'
import { useAuth } from '../../../state/authStore'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import { staffV08Service } from '../../../services/staffV08Service'
import type { PremiumDecision, ProposalInput, StaffTask } from '../../../services/api/staffV08Api'
import { formatViDateTime } from '../../../utils/format'
import { sameUser } from '../../../utils/sameUser'
import { PremiumCheckQueue } from '../../../components/staff/auction/PremiumCheckQueue'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const card = 'rounded-lg border border-white/5 bg-luna-surface'
const vnd = (n: unknown) => (typeof n === 'number' ? `${n.toLocaleString('vi-VN')} đ` : '—')

const CHECK_LABEL: Record<string, string> = {
  wrong_product: 'Khác sản phẩm đã đăng ký',
  missing_accessories: 'Thiếu phụ kiện',
  undisclosed_damage: 'Hư hỏng không có trong ảnh',
  suspected_counterfeit: 'Nghi hàng giả',
}

const DECISIONS: { key: PremiumDecision; label: string; text: string; tone: string }[] = [
  { key: 'MATCH', label: 'Khớp hồ sơ', text: 'Hồ sơ chuyển VERIFIED, đủ điều kiện xếp lịch.', tone: 'border-luna-success/40' },
  { key: 'ADJUST', label: 'Điều chỉnh báo giá', text: 'Gửi báo giá mới. Seller đồng ý lại thì không trả phí lần hai; tier thấp hơn được hoàn chênh lệch.', tone: 'border-luna-primary/40' },
  { key: 'WITHDRAW', label: 'Rút', text: 'Giữ 20% phí kiểm định, hoàn 80%, trả hàng về Seller (Seller chịu ship).', tone: 'border-luna-primary/40' },
  { key: 'REJECT', label: 'Từ chối', text: 'Nghi hàng giả / khai sai cố ý: không hoàn phí, trả hàng (Seller chịu ship), trừ 30 điểm uy tín Seller.', tone: 'border-luna-danger/40' },
]

type Appraisal = Record<string, unknown> & {
  consignment_id: string
  title: string
  status?: string
  service_type?: string
  images?: { url: string; caption: string }[]
  inbound?: { photos?: string[]; checklist?: Record<string, boolean> | null; receive_note?: string | null; received_at?: string | null; discrepancy_report?: string | null } | null
  premium_check?: { decision: string; note: string | null; at: string } | null
  suggestion?: { opening_bid: number; reserve_price: number; estimate_low: number; estimate_high: number; bid_increment: number }
}

/**
 * Kiểm tra hàng Premium của nhóm AUCTION (v0.8 mục 5.6, BR-APP-01/02): đối chiếu ảnh và checklist 4 mục của Operations với hồ sơ,
 * rồi kết luận khớp / điều chỉnh / rút / từ chối. Phải giữ task PREMIUM_CHECK (hạn 1 ngày làm việc).
 * Cũng dùng để xem hồ sơ của task "Hỏi Seller tái đấu giá" (Seller tự chọn trên trang ký gửi của mình).
 */
export function StaffPremiumCheckPage() {
  const [params] = useSearchParams()
  const id = params.get('consignment') ?? ''
  const { user } = useAuth()
  const [a, setA] = useState<Appraisal | null>(null)
  const [task, setTask] = useState<StaffTask | null>(null)
  const [relistTask, setRelistTask] = useState<StaffTask | null>(null)
  const [decision, setDecision] = useState<PremiumDecision | ''>('')
  const [note, setNote] = useState('')
  const [proposal, setProposal] = useState<ProposalInput | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!id) return
    let alive = true
    Promise.all([
      staffAuctionService.getConsignmentAppraisal(id) as unknown as Promise<Appraisal>,
      staffV08Service.listTasks({ queue: 'AUCTION', scope: 'ALL', size: 100 }),
    ]).then(([appraisal, tasks]) => {
      if (!alive) return
      setA(appraisal)
      const mineFor = (type: string) => tasks.data.find((t) => t.consignment_id === id && t.task_type === type && ['OPEN', 'IN_PROGRESS'].includes(t.status)) ?? null
      setTask(mineFor('PREMIUM_CHECK'))
      setRelistTask(mineFor('RELIST_INQUIRY'))
      if (appraisal.suggestion) setProposal((p) => p ?? { ...appraisal.suggestion!, buy_now_price: null, appraisal_note: '' })
    }).catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [id, tick])

  const held = !!task && task.status === 'IN_PROGRESS' && !!user && sameUser(task.assignee_id, user.user_id)

  const claim = async () => {
    if (!task) return
    setBusy(true)
    setError('')
    try {
      await staffV08Service.claimTask(task.task_id)
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED' ? 'Bạn đang giữ đủ 5 task. Trả bớt một task trước khi nhận thêm.' : getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!decision || (decision !== 'MATCH' && !note.trim()) || (decision === 'ADJUST' && !proposal)) return
    setBusy(true)
    setError('')
    try {
      await staffV08Service.premiumCheck(id, decision, note.trim(), decision === 'ADJUST' ? proposal : null)
      setDone(DECISIONS.find((d) => d.key === decision)!.label)
      setTick((t) => t + 1)
      backToMyTasks(`Đã kết luận kiểm tra hàng Premium ${id}: ${DECISIONS.find((d) => d.key === decision)!.label}.`)
    } catch (e) {
      setError(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  // Mở từ menu (không kèm mã hồ sơ): hiện danh sách kiện Premium chờ kiểm tra
  if (!id) return <PremiumCheckQueue />
  if (!a) return error ? <p role="alert" className="text-sm text-luna-danger">{error}</p> : <div className={`${card} h-96 animate-pulse`} />

  const inbound = a.inbound ?? null
  const photos = inbound?.photos ?? []
  const checklist = inbound?.checklist ?? null
  const setP = (k: keyof ProposalInput, v: string) => setProposal((p) => (p ? { ...p, [k]: v === '' ? null : Number(v.replace(/\D/g, '')) } : p))

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Kiểm tra hàng Premium</h1>
          <p className="mt-2 text-sm font-medium text-luna-text">{a.title}</p>
          <p className="luna-num mt-0.5 text-xs text-luna-muted">{[a.consignment_id, a.service_type, a.status].filter(Boolean).join(' · ')}</p>
        </div>
        <Link to="/staff/tasks" className="rounded-lg border border-luna-line px-3 py-2 text-sm text-luna-body hover:text-luna-text">Về hàng đợi task</Link>
      </header>

      {relistTask && (
        <p className={`${card} border-luna-primary/30 p-4 text-sm text-luna-body`}>
          <b className="text-luna-text">Hồ sơ đang chờ Seller quyết định tái đấu giá</b> (sau UNSOLD hoặc Winner bùng). Liên hệ Seller; Seller tự chọn "Tái đấu giá" hoặc "Không tái đấu giá" trên trang ký gửi. Task tự đóng khi Seller chọn.
        </p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-6">
          <section className={`${card} p-5`}>
            <h2 className="text-lg font-semibold text-luna-text">Ảnh Operations chụp khi nhận hàng</h2>
            {photos.length === 0 ? <p className="mt-2 text-sm text-luna-muted">Chưa có ảnh nhận hàng.</p> : (
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {photos.map((u) => <li key={u}><a href={u} target="_blank" rel="noreferrer"><img src={u} alt="Ảnh nhận hàng" className="aspect-square w-full rounded-lg object-cover" /></a></li>)}
              </ul>
            )}
            {inbound?.received_at && <p className="mt-3 text-xs text-luna-muted">Nhận lúc {formatViDateTime(inbound.received_at)}</p>}
          </section>
          <section className={`${card} p-5`}>
            <h2 className="text-lg font-semibold text-luna-text">Checklist của Operations</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {Object.keys(CHECK_LABEL).map((k) => {
                const ticked = !!checklist?.[k]
                return (
                  <li key={k} className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${ticked ? 'border-luna-danger/40 text-luna-danger' : 'border-luna-line text-luna-body'}`}>
                    <Icon name={ticked ? 'error' : 'check_circle'} className="text-lg" />{CHECK_LABEL[k]}
                  </li>
                )
              })}
            </ul>
            {inbound?.receive_note && <p className="mt-3 rounded-lg bg-luna-bg p-3 text-sm text-luna-text">“{inbound.receive_note}”</p>}
            {inbound?.discrepancy_report && <p className="mt-2 text-sm text-luna-danger">{inbound.discrepancy_report}</p>}
          </section>
          {(a.images?.length ?? 0) > 0 && (
            <section className={`${card} p-5`}>
              <h2 className="text-lg font-semibold text-luna-text">Ảnh Seller đăng ký</h2>
              <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                {a.images!.map((img) => <li key={img.url}><img src={img.url} alt={img.caption} className="aspect-square w-full rounded-lg object-cover" /></li>)}
              </ul>
            </section>
          )}
        </div>

        <aside className={`${card} flex flex-col gap-4 p-5 xl:sticky xl:top-24`}>
          {a.premium_check ? (
            <div className="rounded-lg border border-luna-primary/30 p-4 text-sm">
              <p className="font-semibold text-luna-text">Đã kết luận: {DECISIONS.find((d) => d.key === a.premium_check!.decision)?.label ?? a.premium_check.decision}</p>
              <p className="mt-1 text-xs text-luna-muted">{formatViDateTime(a.premium_check.at)}</p>
              {a.premium_check.note && <p className="mt-2 text-luna-body">“{a.premium_check.note}”</p>}
            </div>
          ) : !task ? (
            <p className="text-sm text-luna-muted">Không có task kiểm tra hàng đang mở cho hồ sơ này.</p>
          ) : !held ? (
            <>
              <p className="text-sm text-luna-body">{task.status === 'IN_PROGRESS' ? 'Đồng nghiệp đang giữ task này.' : `Task chưa ai nhận. Hạn ${task.sla_due_at ? formatViDateTime(task.sla_due_at) : '—'}.`}</p>
              {task.status === 'OPEN' && <button type="button" disabled={busy} onClick={() => void claim()} className="nx-gold inline-flex min-h-11 items-center justify-center px-3 text-sm disabled:opacity-50">Nhận task</button>}
            </>
          ) : (
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-semibold text-luna-text">Kết luận</legend>
                {DECISIONS.map((d) => (
                  <label key={d.key} className={`flex cursor-pointer gap-2 rounded-lg border p-3 ${decision === d.key ? d.tone + ' bg-luna-bg' : 'border-luna-line'}`}>
                    <input type="radio" name="decision" checked={decision === d.key} onChange={() => setDecision(d.key)} className="mt-1 accent-luna-primary" />
                    <span><span className="block text-sm font-semibold text-luna-text">{d.label}</span><span className="block text-xs text-luna-muted">{d.text}</span></span>
                  </label>
                ))}
              </fieldset>
              {decision === 'ADJUST' && proposal && (
                <div className="grid grid-cols-2 gap-2">
                  {([['opening_bid', 'Giá khởi điểm'], ['reserve_price', 'Giá sàn (Reserve)'], ['estimate_low', 'Giá trị thấp'], ['estimate_high', 'Giá trị cao'], ['bid_increment', 'Bước giá'], ['buy_now_price', 'Mua ngay (tuỳ chọn)']] as const).map(([k, l]) => (
                    <label key={k} className="text-xs text-luna-muted">{l}
                      <input inputMode="numeric" value={proposal[k] == null ? '' : String(proposal[k])} onChange={(e) => setP(k, e.target.value)}
                        className="mt-1 w-full rounded-lg border border-luna-line bg-luna-bg px-2.5 py-2 text-sm text-luna-text" />
                    </label>
                  ))}
                  <p className="col-span-2 text-xs text-luna-muted">Reserve ≥ giá khởi điểm; Mua ngay (nếu có) phải cao hơn Reserve. Giá khởi điểm hiện {vnd(proposal.opening_bid)}.</p>
                </div>
              )}
              <label htmlFor="pc-note" className="text-sm font-semibold text-luna-text">Ghi chú {decision !== 'MATCH' && <span className="text-luna-danger">*</span>}</label>
              <textarea id="pc-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-lg border border-luna-line bg-luna-bg px-3 py-2 text-sm text-luna-text focus:border-luna-primary focus:outline-none" />
              <button type="submit" disabled={busy || !decision || (decision !== 'MATCH' && !note.trim())} className="nx-gold inline-flex min-h-11 items-center justify-center px-3 text-sm disabled:opacity-50">Gửi kết luận</button>
            </form>
          )}
          {done && <p role="status" className="text-sm text-luna-success">Đã ghi kết luận: {done}.</p>}
          {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
        </aside>
      </div>
    </div>
  )
}
