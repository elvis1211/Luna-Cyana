import { useEffect, useState } from 'react'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { staffV08Service } from '../../../services/staffV08Service'
import type { ConsignmentReturn, StaffTask } from '../../../services/api/staffV08Api'
import { useAuth } from '../../../state/authStore'
import { formatViDateTime } from '../../../utils/format'
import { heldByColleague, sameUser } from '../../../utils/sameUser'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'

const card = 'rounded-2xl border border-white/5 bg-luna-surface'
const idNum = (v: unknown) => Number(String(v ?? '').replace(/\D/g, '')) || -1
type Tab = ConsignmentReturn['status']
const TABS: [Tab, string][] = [['PENDING', 'Chờ bàn giao'], ['HANDED_OVER', 'Đang giao'], ['DELIVERED', 'GHN đã giao'], ['RECEIVED', 'Người bán đã nhận']]
const REASON: Record<string, string> = {
  WITHDRAWN: 'Rút ký gửi (Seller hoặc Auction)', REJECTED: 'Auction từ chối sau kiểm tra', CLOSED: 'Seller không tái đấu giá',
}

/**
 * Trả hàng ký gửi Premium về Seller (v0.8 mục 5.5-5.6): Seller rút, Auction rút/từ chối sau kiểm tra, hoặc Seller không tái đấu giá.
 * Seller chịu phí ship. Bàn giao cho GHN phải giữ task CONSIGNMENT_RETURN.
 */
export function StaffConsignmentReturnsPage() {
  const { user } = useAuth()
  const [status, setStatus] = useState<Tab>('PENDING')
  const [rows, setRows] = useState<ConsignmentReturn[] | null>(null)
  const [tasks, setTasks] = useState<StaffTask[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([staffV08Service.consignmentReturns(status), staffV08Service.listTasks({ queue: 'OPERATIONS', scope: 'ALL', size: 100 })])
      .then(([r, t]) => { if (alive) { setRows(r.data); setTasks(t.data.filter((x) => x.task_type === 'CONSIGNMENT_RETURN')) } })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [status, tick])

  const taskFor = (returnId: string) => tasks.find((t) => t.ref_id === idNum(returnId) && ['OPEN', 'IN_PROGRESS'].includes(t.status))
  // Ẩn phiếu đồng nghiệp đang giữ task
  const visible = (rows ?? []).filter((r) => !heldByColleague(taskFor(r.return_id), user?.user_id))

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key)
    setError('')
    try {
      await fn()
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED' ? 'Bạn đang giữ đủ 5 task.' : getErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="bm-ui-title text-[2rem] text-luna-text">Trả hàng ký gửi về Seller</h1>
        <p className="mt-1 text-sm text-luna-body">Seller chịu phí ship. Nhận task rồi bấm bàn giao: hệ thống tạo vận đơn GHN tới địa chỉ mặc định của người bán. Khi GHN giao xong, người bán xác nhận đã nhận để đóng đơn.</p>
      </header>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([s, label]) => (
          <button key={s} type="button" onClick={() => { setStatus(s); setRows(null) }} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${status === s ? 'border-luna-primary bg-luna-primary/10 text-luna-primary' : 'border-luna-line text-luna-body'}`}>
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows ? <div className={`${card} h-40 animate-pulse`} /> : visible.length === 0 ? <p className={`${card} p-6 text-sm text-luna-muted`}>Không có phiếu nào.</p> : (
        <ul className="flex flex-col gap-2">
          {visible.map((r) => {
            const t = taskFor(r.return_id)
            const held = !!t && t.status === 'IN_PROGRESS' && !!user && sameUser(t.assignee_id, user.user_id)
            return (
              <li key={r.return_id} className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
                <span className="min-w-0 text-sm">
                  <span className="block font-semibold text-luna-text">{r.product_name} <span className="font-mono text-xs font-normal text-luna-muted">{r.return_id} · {r.consignment_id}</span></span>
                  <span className="block text-xs text-luna-muted">{r.seller_name} · {REASON[r.reason] ?? r.reason} · tạo {formatViDateTime(r.created_at)}</span>
                  {r.tracking_code && <span className="block text-xs text-luna-body">GHN {r.tracking_code} · {r.handed_over_at ? formatViDateTime(r.handed_over_at) : ''}</span>}
                  {r.delivered_at && <span className="block text-xs text-luna-body">GHN đã giao {formatViDateTime(r.delivered_at)}</span>}
                  {r.received_at && <span className="block text-xs text-luna-success">Người bán xác nhận đã nhận {formatViDateTime(r.received_at)}</span>}
                </span>
                {r.status === 'HANDED_OVER' && (
                  <button type="button" disabled={busy === r.return_id} onClick={() => void run(r.return_id, () => staffV08Service.ghnDemoReturnDelivered(r.return_id))}
                    className="inline-flex min-h-9 items-center rounded-lg border border-luna-primary/40 px-3 text-sm font-semibold text-luna-primary transition hover:bg-luna-primary/10 disabled:opacity-50">
                    GHN đã giao (demo)
                  </button>
                )}
                {r.status === 'PENDING' && (
                  held ? (
                    // Mã vận đơn do GHN tạo khi bàn giao (tới địa chỉ mặc định của người bán), không nhập tay
                    <button type="button" disabled={busy === r.return_id}
                      onClick={() => void run(r.return_id, () => staffV08Service.handOverReturn(r.return_id)
                        .then((x) => { backToMyTasks(`Đã bàn giao trả hàng ${r.return_id} cho GHN.`); return x }))}
                      className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">
                      {busy === r.return_id ? 'Đang tạo vận đơn…' : 'Bàn giao & tạo vận đơn GHN'}
                    </button>
                  ) : t?.status === 'OPEN' ? (
                    <button type="button" disabled={busy === r.return_id} onClick={() => void run(r.return_id, () => staffV08Service.claimTask(t.task_id))} className="nx-gold inline-flex min-h-9 items-center px-3 text-sm disabled:opacity-50">Nhận task</button>
                  ) : <span className="text-xs text-luna-muted">Không có task mở</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
