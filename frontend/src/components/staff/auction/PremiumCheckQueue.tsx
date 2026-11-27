import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { useAuth } from '../../../state/authStore'
import { ApiError, getErrorMessage } from '../../../services/apiError'
import { staffAuctionService } from '../../../services/staffAuctionService'
import { staffV08Service } from '../../../services/staffV08Service'
import type { StaffTask } from '../../../services/api/staffV08Api'
import { formatViDateTime } from '../../../utils/format'
import { sameUser } from '../../../utils/sameUser'
import { TASK_TYPE_LABEL } from '../../../utils/staffTaskLinks'

const card = 'rounded-md border border-white/5 bg-luna-surface'
const TYPES = ['PREMIUM_CHECK', 'RELIST_INQUIRY']

type Row = StaffTask & { title: string }

/**
 * Danh sách hồ sơ Premium chờ nhóm AUCTION kiểm tra (mở từ menu, không kèm ?consignment=).
 * Task PREMIUM_CHECK sinh ngay khi Operations nhập kho kiện Premium; ai bấm Nhận trước thì người đó xử lý.
 */
export function PremiumCheckQueue() {
  const { user } = useAuth()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    staffV08Service
      .listTasks({ queue: 'AUCTION', scope: 'ALL', size: 100 })
      .then(async (res) => {
        const tasks = res.data.filter((t) => TYPES.includes(t.task_type) && ['OPEN', 'IN_PROGRESS'].includes(t.status) && t.consignment_id)
        // Tên hiện vật lấy từ hồ sơ thẩm định (danh sách task chỉ có mã)
        const withTitle = await Promise.all(tasks.map(async (t) => {
          const a = await staffAuctionService.getConsignmentAppraisal(t.consignment_id!).catch(() => null) as { title?: string } | null
          return { ...t, title: a?.title ?? t.consignment_id! }
        }))
        if (alive) setRows(withTitle)
      })
      .catch((e) => { if (alive) setError(getErrorMessage(e)) })
    return () => { alive = false }
  }, [tick])

  const claim = async (taskId: string) => {
    setBusy(taskId)
    setError('')
    try {
      await staffV08Service.claimTask(taskId)
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'TASK_LIMIT_REACHED' ? 'Bạn đang giữ đủ 5 task. Trả bớt một task trước khi nhận thêm.' : getErrorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const link = (t: Row) => `/staff/auction/premium-check?consignment=${encodeURIComponent(t.consignment_id!)}`

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-semibold text-luna-text sm:text-4xl">Kiểm tra hàng Premium</h1>
        <p className="mt-2 text-sm leading-relaxed text-luna-body">
          Kiện Premium Operations đã nhập kho, chờ nhóm Đấu giá đối chiếu ảnh và checklist với hồ sơ. Nhận task rồi mở hồ sơ để kết luận.
        </p>
      </header>
      {error && <p role="alert" className="text-sm text-luna-danger">{error}</p>}
      {!rows ? (
        <div className={`${card} h-40 animate-pulse`} aria-busy="true" />
      ) : rows.length === 0 ? (
        <section className={`${card} flex flex-col items-center gap-2 p-10 text-center`}>
          <Icon name="inventory_2" className="text-4xl! text-luna-muted" />
          <p className="font-semibold text-luna-text">Chưa có kiện Premium nào chờ kiểm tra</p>
          <p className="text-sm text-luna-body">Task xuất hiện ngay khi Operations xác nhận nhập kho một kiện Premium.</p>
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((t) => {
            const mine = t.status === 'IN_PROGRESS' && !!user && sameUser(t.assignee_id, user.user_id)
            const other = t.status === 'IN_PROGRESS' && !mine
            return (
              <li key={t.task_id} className={`${card} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}>
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wider text-luna-body">{t.consignment_id} · {TASK_TYPE_LABEL[t.task_type] ?? t.task_type}</p>
                  <p className="mt-1 truncate font-semibold text-luna-text">{t.title}</p>
                  <p className="mt-1 text-xs text-luna-body">
                    Tạo lúc {formatViDateTime(t.created_at)}{t.sla_due_at ? ` · hạn xử lý ${formatViDateTime(t.sla_due_at)}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {mine && <span className="rounded-full bg-luna-primary/10 px-2.5 py-1 text-xs font-semibold text-luna-primary">Bạn đang giữ</span>}
                  {other && <span className="rounded-full bg-white/5 px-2.5 py-1 text-xs font-semibold text-luna-body">Staff khác đang giữ</span>}
                  {t.status === 'OPEN' && (
                    <button type="button" disabled={busy != null} onClick={() => void claim(t.task_id)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-luna-primary px-4 text-sm font-bold text-luna-on-primary disabled:opacity-60">
                      <Icon name="pan_tool" className="text-base" />{busy === t.task_id ? 'Đang nhận…' : 'Nhận task'}
                    </button>
                  )}
                  <Link to={link(t)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-luna-line px-4 text-sm font-semibold text-luna-text hover:border-luna-primary hover:text-luna-primary">
                    <Icon name="open_in_new" className="text-base" />Mở hồ sơ
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
