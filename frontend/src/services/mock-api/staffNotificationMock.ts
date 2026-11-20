// MOCK API — thông báo của Staff (dùng khi VITE_USE_MOCK_API=true)
import type { StaffNotification, StaffNotificationList } from '../../types/staffNotification'

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()

const items: StaffNotification[] = [
  { notification_id: 'NTF-003', kind: 'TASK_LEASE_EXPIRING', title: 'Task sắp hết hạn giữ', body: 'Task TSK-014 sẽ hết hạn giữ sau 15 phút. Hoàn tất hoặc trả task trước khi hết hạn.', link: '/staff/home', created_at: minutesAgo(5), read: false },
  { notification_id: 'NTF-002', kind: 'TASK_ASSIGNED', title: 'Bạn được giao một task', body: 'Admin giao cho bạn task TSK-012. Lý do: Cân tải hàng đợi.', link: '/staff/home', created_at: minutesAgo(40), read: false },
  { notification_id: 'NTF-001', kind: 'TASK_REVOKED', title: 'Task của bạn đã bị thu hồi', body: 'Task TSK-009 đã được Admin trả về hàng đợi.', link: '/staff/home', created_at: minutesAgo(180), read: true },
]

const unread = () => items.filter((n) => !n.read).length

export const listNotifications = async (params: { page?: number; size?: number } = {}): Promise<StaffNotificationList> => {
  const page = params.page ?? 1
  const size = params.size ?? 20
  return {
    data: items.slice((page - 1) * size, page * size).map((n) => ({ ...n })),
    pagination: { page, size, total_items: items.length, total_pages: Math.max(1, Math.ceil(items.length / size)) },
    unread_count: unread(),
  }
}

export const unreadCount = async () => ({ unread_count: unread() })

export const markRead = async (notificationId: string) => {
  const n = items.find((x) => x.notification_id === notificationId)
  if (n) n.read = true
  return { unread_count: unread() }
}

export const markAllRead = async () => {
  items.forEach((n) => { n.read = true })
  return { unread_count: 0 }
}
