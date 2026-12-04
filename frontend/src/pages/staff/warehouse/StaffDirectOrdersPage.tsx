import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { staffV08Service } from '../../../services/staffV08Service'
import type { GhnEvent, StaffDirectOrder, StaffTask } from '../../../services/api/staffV08Api'
import { useAuth } from '../../../state/authStore'
import { formatViDateTime } from '../../../utils/format'
import { heldByColleague, sameUser } from '../../../utils/sameUser'
import { backToMyTasks } from '../../../components/staff/common/backToMyTasks'
import { StaffDashboardHeader } from '../../../components/staff/common/StaffDashboardUi'
import { ShippingTabs } from '../../../components/staff/warehouse/ShippingTabs'

const card = 'rounded-luna border border-luna-line bg-luna-elevated/50'
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`
const idNum = (v: unknown) => Number(String(v ?? '').replace(/\D/g, '')) || -1
const STATUS: Record<string, string> = { CONFIRMED: 'Chờ GHN lấy hàng', SHIPPING: 'Đang giao', RETURNING: 'Đang hoàn về người bán' }
/** Sự kiện hợp lệ theo trạng thái đơn (khớp DirectOrderLifecycleService.ghnEvent) */
const EVENTS: Record<string, { key: GhnEvent; label: string }[]> = {
  CONFIRMED: [{ key: 'PICKED_UP', label: 'GHN đã lấy hàng' }],
  SHIPPING: [{ key: 'DELIVERED', label: 'Giao thành công' }, { key: 'DELIVERY_FAILED', label: 'Giao thất bại' }, { key: 'BUYER_REFUSED', label: 'Người mua từ chối nhận (COD)' }],
  RETURNING: [{ key: 'RETURNED_TO_SELLER', label: 'Đã hoàn về người bán' }],
}

/**
 * Đơn Mua trên sàn đã có vận đơn (v0.8 mục 4.2, 7.1, 7.4): GHN đang chạy demo nên OPERATIONS ghi tay các sự kiện GHN.
 * GHN không lấy hàng sau 4 ngày: liên hệ GHN; nếu không lấy được thì huỷ đơn (hoàn 100%, không phạt người bán) — phải giữ task.
 */
export function StaffDirectOrdersPage() {
  const [params] = useSearchParams()
  const { user } = useAuth()
  const [delayed, setDelayed] = useState(params.get('delayed') === '1')
  const [rows, setRows] = useState<StaffDirectOrder[] | null>(null)
  const [tasks, setTasks] = useState<StaffTask[]>([])
  const taskOf = (orderId: string) => tasks.find((x) => x.ref_id === idNum(orderId) && ['OPEN', 'IN_PROGRESS'].includes(x.status))
  // Ẩn đơn đồng nghiệp đang giữ task
  const visible = (rows ?? []).filter((o) => !heldByColleague(taskOf(o.order_id), user?.user_id))
  const [reason, setReason] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    Promise.all([staffV08Service.directOrders({ delayed }), staffV08Service.listTasks({ queue: 'OPERATIONS', scope: 'ALL', size: 100 })])
      .then(([r, t]) => { if (alive) { setRows(r.data); setTasks(t.data.filter((x) => x.task_type === 'ORDER_PICKUP_DELAY')) } })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [delayed, tick])

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key)
    setError('')
    setNotice('')
    try {
      await fn()
      setNotice(done)
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED' ? 'Bạn đang giữ đủ 5 task.' : getErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ShippingTabs />
      <StaffDashboardHeader
        title="Vận chuyển đơn Mua trên sàn"
        text="Người bán tự gửi hàng qua GHN; kho không đóng gói. GHN đang ở chế độ demo: ghi nhận lấy hàng, giao, giao thất bại, từ chối nhận, hoàn hàng tại đây."
      />
      <label className="flex items-center gap-2 text-sm text-luna-body">
        <input type="checkbox" checked={delayed} onChange={(e) => { setDelayed(e.target.checked); setRows(null) }} className="accent-luna-primary" />
        Chỉ đơn GHN chưa lấy hàng sau 4 ngày
      </label>
      {notice && <p role="status" className="text-sm text-luna-success">{notice}</p>}
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows ? (error ? null : <div className={`${card} h-40 animate-pulse`} />) : visible.length === 0 ? <p className={`${card} p-6 text-sm text-luna-muted`}>Không có đơn nào.</p> : (
        <ul className="flex flex-col gap-2">
          {visible.map((o) => {
            const t = taskOf(o.order_id)
            const held = !!t && t.status === 'IN_PROGRESS' && !!user && sameUser(t.assignee_id, user.user_id)
            return (
              <li key={o.order_id} className={`${card} flex flex-col gap-3 p-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="block text-base font-semibold text-luna-text">{o.product_name}{o.line_count > 1 ? ` (+${o.line_count - 1})` : ''} <span className="luna-num text-xs font-normal text-luna-muted">{o.order_id}</span></span>
                    <span className="mt-0.5 block text-xs text-luna-muted">Vận đơn <span className="luna-num text-luna-body">{o.waybill_code}</span> · tạo {o.waybill_created_at ? formatViDateTime(o.waybill_created_at) : '—'} · {o.seller_name ?? '—'} → {o.buyer_name}</span>
                    <span className="mt-1 block text-xs text-luna-body">{o.payment_method === 'COD' ? <>COD <b className="luna-num font-semibold text-luna-text">{vnd(o.total_amount)}</b></> : o.payment_method === 'NEXUS_WALLET' ? 'Đã thanh toán bằng Ví Luna Cyana' : 'Đã thanh toán VNPAY'}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    {o.pickup_delayed && <span className="rounded-full border border-luna-danger/40 px-2 py-0.5 text-[11px] font-semibold text-luna-danger">Quá 4 ngày</span>}
                    <span className="rounded-full border border-luna-line px-2.5 py-0.5 text-xs text-luna-text">{STATUS[o.order_status] ?? o.order_status}</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(EVENTS[o.order_status] ?? []).map((ev) => (
                    <button key={ev.key} type="button" disabled={busy === o.order_id}
                      onClick={() => void run(o.order_id, () => staffV08Service.ghnEvent(o.order_id, ev.key, ''), `Đã ghi "${ev.label}" cho ${o.order_id}.`)}
                      className="rounded-lg border border-luna-line px-3 py-1.5 text-sm text-luna-text hover:border-luna-primary/60 disabled:opacity-50">{ev.label}</button>
                  ))}
                </div>
                {o.pickup_delayed && o.order_status === 'CONFIRMED' && (
                  held ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input aria-label="Lý do huỷ" placeholder="Lý do huỷ (bắt buộc)" value={reason[o.order_id] ?? ''} onChange={(e) => setReason((r) => ({ ...r, [o.order_id]: e.target.value }))}
                        className="min-w-60 flex-1 rounded-lg border border-luna-line bg-luna-bg px-2.5 py-1.5 text-sm text-luna-text" />
                      <button type="button" disabled={busy === o.order_id || !(reason[o.order_id] ?? '').trim()}
                        onClick={() => void run(o.order_id, () => staffV08Service.cancelForPickupDelay(o.order_id, reason[o.order_id].trim())
                        .then((r) => { backToMyTasks(`Đã huỷ ${o.order_id}, hoàn 100% cho người mua.`); return r }), `Đã huỷ ${o.order_id}, hoàn 100% cho người mua.`)}
                        className="rounded-lg border border-luna-danger/50 px-3 py-1.5 text-sm font-semibold text-luna-danger disabled:opacity-50">Huỷ đơn (không phạt người bán)</button>
                    </div>
                  ) : t?.status === 'OPEN' ? (
                    <button type="button" disabled={busy === o.order_id} onClick={() => void run(o.order_id, () => staffV08Service.claimTask(t.task_id), 'Đã nhận task.')} className="nx-gold inline-flex min-h-9 w-fit items-center px-3 text-sm disabled:opacity-50">Nhận task xử lý chậm lấy hàng</button>
                  ) : <p className="text-xs text-luna-muted">Chưa có task xử lý.</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
