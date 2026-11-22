import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../common/Icon'
import { getErrorMessage } from '../../../services/apiError'
import { staffNotificationService } from '../../../services/staffNotificationService'
import type { StaffNotification } from '../../../types/staffNotification'
import { formatViDateTime } from '../../../utils/format'

const POLL_MS = 60_000

const KIND_ICON: Record<StaffNotification['kind'], string> = {
  TASK_ASSIGNED: 'assignment_ind',
  TASK_LEASE_EXPIRING: 'timer',
  TASK_REVOKED: 'assignment_return',
  TASK_LEASE_EXPIRED: 'timer_off',
}

/** Chuông thông báo công việc của Staff (SCRUM-558): số chưa đọc, danh sách mới nhất, đánh dấu đã đọc */
export function StaffNotificationBell() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [items, setItems] = useState<StaffNotification[] | null>(null)
  const [error, setError] = useState('')
  const box = useRef<HTMLDivElement>(null)

  const refreshCount = useCallback(() => {
    staffNotificationService.unreadCount().then((r) => setUnread(r.unread_count), () => undefined)
  }, [])

  useEffect(() => {
    refreshCount()
    const timer = window.setInterval(refreshCount, POLL_MS)
    return () => window.clearInterval(timer)
  }, [refreshCount])

  useEffect(() => {
    if (!open) return
    let alive = true
    staffNotificationService.listNotifications({ page: 1, size: 10 })
      .then((r) => { if (alive) { setItems(r.data); setUnread(r.unread_count); setError('') } })
      .catch((e) => alive && setError(getErrorMessage(e)))
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => { alive = false; document.removeEventListener('mousedown', close) }
  }, [open])

  async function openItem(n: StaffNotification) {
    if (!n.read) {
      const r = await staffNotificationService.markRead(n.notification_id).catch(() => null)
      if (r) setUnread(r.unread_count)
      setItems((list) => list?.map((x) => (x.notification_id === n.notification_id ? { ...x, read: true } : x)) ?? null)
    }
    if (n.link) { setOpen(false); navigate(n.link) }
  }

  async function readAll() {
    const r = await staffNotificationService.markAllRead().catch(() => null)
    if (r) { setUnread(0); setItems((list) => list?.map((x) => ({ ...x, read: true })) ?? null) }
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
        aria-expanded={open}
        className="relative grid size-9 place-items-center rounded-full text-luna-body transition hover:bg-white/5 hover:text-luna-text"
      >
        <Icon name="notifications" className="text-xl" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-luna-danger px-1 text-[10px] font-bold leading-4 text-luna-on-primary">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-30 w-[22rem] overflow-hidden rounded-xl border border-white/10 bg-luna-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
            <span className="text-sm font-semibold text-luna-text">Thông báo</span>
            {unread > 0 && (
              <button type="button" onClick={() => void readAll()} className="text-xs font-semibold text-luna-primary hover:text-luna-primary-soft">
                Đánh dấu tất cả đã đọc
              </button>
            )}
          </div>
          {error ? (
            <p className="px-4 py-6 text-sm text-luna-danger">{error}</p>
          ) : items === null ? (
            <p className="px-4 py-6 text-sm text-luna-muted">Đang tải…</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-luna-muted">Chưa có thông báo nào.</p>
          ) : (
            <ul className="max-h-96 divide-y divide-white/5 overflow-y-auto">
              {items.map((n) => (
                <li key={n.notification_id}>
                  <button type="button" onClick={() => void openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-white/5 ${n.read ? 'opacity-70' : ''}`}>
                    <Icon name={KIND_ICON[n.kind] ?? 'notifications'} className={`mt-0.5 text-lg ${n.read ? 'text-luna-muted' : 'text-luna-primary'}`} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-semibold text-luna-text">
                        {n.title}
                        {!n.read && <span className="size-1.5 shrink-0 rounded-full bg-luna-primary" aria-label="Chưa đọc" />}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-luna-muted">{n.body}</span>
                      <span className="mt-1 block font-mono text-[11px] text-luna-muted">{formatViDateTime(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
